"""Нашлось! Local-only demo with intentionally fictional items and claims."""
from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import mimetypes
import os
from contextlib import contextmanager
from datetime import datetime, timezone
from html import escape
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "dist"
ACCOUNTS = {"visitor-a": "visitor", "visitor-b": "visitor", "staff": "staff"}
NAMES = {"visitor-a": "Учебный заявитель A", "visitor-b": "Учебный заявитель Б", "staff": "Сотрудник бюро"}
ITEMS = {i["i"]: i for i in json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))}
STATUSES = {"submitted": "На проверке", "needs_info": "Нужна примета", "approved": "Одобрена", "rejected": "Отклонена"}
QUESTIONS = {
    "inner": "Уточните, есть ли примета на внутренней стороне вещи.",
    "edge": "Уточните, как выглядит край или застёжка вещи.",
    "material": "Уточните цвет и материал детали, которую не видно на общем фото.",
}
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
ID = re.compile(r"[1-9][0-9]{0,8}")
STATIC_PATH = re.compile(r"(?:/[A-Za-z0-9_.-]+|/art/[A-Za-z0-9_.-]+)")
MAX_FORM = 4096
SESSION_SECONDS = 3600
CSS_POLICY = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; "
    "object-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    name TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('visitor','staff')),
    salt TEXT NOT NULL, password TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY,
    username TEXT NOT NULL REFERENCES users(name) ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS claims (
    id INTEGER PRIMARY KEY,
    item INTEGER NOT NULL,
    owner TEXT NOT NULL REFERENCES users(name),
    detail TEXT NOT NULL,
    response TEXT,
    question TEXT,
    status TEXT NOT NULL CHECK(status IN ('submitted','needs_info','approved','rejected')),
    updated TEXT NOT NULL,
    UNIQUE(item, owner)
);
CREATE UNIQUE INDEX IF NOT EXISTS accepted_once ON claims(item) WHERE status = 'approved';
CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY,
    claim INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK(state IN ('submitted','needs_info','approved','rejected')),
    who TEXT NOT NULL, reason TEXT NOT NULL, at TEXT NOT NULL
);
"""

def shown(value):
    return escape(str(value), quote=True)

def stamp():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

def new_token():
    return secrets.token_urlsafe(32)

def fingerprint(token):
    return hashlib.sha256(token.encode("ascii")).hexdigest()

def password_digest(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 210000).hex()

@contextmanager
def database(path):
    con = sqlite3.connect(path, timeout=5, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    try:
        yield con
    finally:
        con.close()

@contextmanager
def tx(con):
    con.execute("BEGIN IMMEDIATE")
    try:
        yield
    except BaseException:
        con.execute("ROLLBACK")
        raise
    else:
        con.execute("COMMIT")

def initialize(path, fixture_passwords=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    with database(path) as con:
        con.execute("PRAGMA journal_mode = WAL")
        con.executescript(SCHEMA)
        with tx(con):
            if con.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                return None
            creds = fixture_passwords or {name: secrets.token_urlsafe(12) for name in ACCOUNTS}
            for name, role in ACCOUNTS.items():
                salt = secrets.token_hex(16)
                con.execute(
                    "INSERT INTO users VALUES (?,?,?,?)", (name, role, salt, password_digest(creds[name], salt))
                )
    return creds

def trail(con, claim_id, state, who, message, at):
    con.execute("INSERT INTO history(claim,state,who,reason,at) VALUES (?,?,?,?,?)",
                (claim_id, state, who, message, at))

def item_number(text):
    if not re.fullmatch(r"(?:0|[1-9][0-9]?)", text):
        raise RequestError(400, "Выберите вещь из учебного каталога.")
    number = int(text)
    if number not in ITEMS:
        raise RequestError(400, "Выберите вещь из учебного каталога.")
    return number

def validate_note(note):
    note = " ".join(note.split())
    if len(note) < 6 or len(note) > 150:
        raise RequestError(400, "Опишите одну вымышленную примету длиной от 6 до 150 знаков.")
    if "@" in note or re.search(r"(?:\d[\s()+-]*){7}", note) or re.search(r"(?:https?://|www\.)", note, re.I):
        raise RequestError(400, "В учебной примете не нужны телефоны, адреса почты или ссылки.")
    return note

class RequestError(Exception):
    def __init__(self, code, explanation):
        super().__init__(explanation)
        self.code = code
        self.explanation = explanation

class LocalApp(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, port, db):
        self.db = Path(db).resolve()
        super().__init__(("127.0.0.1", port), Handler)
        self.allowed_hosts = {f"127.0.0.1:{self.server_port}", f"localhost:{self.server_port}"}

class Handler(BaseHTTPRequestHandler):
    server_version = "NashlosDemo"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, fmt, *args):
        # Requests never write evidence, session cookies, or credentials to logs.
        return

    def _gate(self):
        self.user = None
        self.extra = []
        self.head_only = self.command == "HEAD"
        self.host = self.headers.get("Host", "").lower()
        if self.host not in self.server.allowed_hosts:
            raise RequestError(400, "Сайт открыт только на локальном адресе.")
        try:
            self.jar = SimpleCookie(self.headers.get("Cookie", ""))
        except CookieError:
            self.jar = SimpleCookie()
        raw_csrf = self._cookie("nashlos_csrf")
        if TOKEN.fullmatch(raw_csrf):
            self.csrf = raw_csrf
        else:
            self.csrf = new_token()
            self.extra.append(("Set-Cookie", f"nashlos_csrf={self.csrf}; Path=/; HttpOnly; SameSite=Strict"))

    def _me(self, con):
        raw = self._cookie("nashlos_demo")
        if TOKEN.fullmatch(raw):
            self.user = con.execute(
                "SELECT u.name,u.role FROM sessions s JOIN users u ON u.name=s.username "
                "WHERE s.digest=? AND s.expires>?", (fingerprint(raw), int(time.time()))
            ).fetchone()

    def _cookie(self, key):
        return self.jar[key].value if key in self.jar else ""

    def _require(self, role):
        if self.user is None:
            raise RequestError(401, "Сначала войдите в учебный кабинет.")
        if self.user["role"] != role:
            raise RequestError(403, "Этот раздел недоступен для текущей роли.")

    def _send(self, status, body, content_type="text/html; charset=utf-8", *, sensitive=True):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", CSS_POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Permissions-Policy", "geolocation=(), camera=(), microphone=()")
        self.send_header("Cache-Control", "no-store" if sensitive else "no-cache")
        for key, value in self.extra:
            self.send_header(key, value)
        self.end_headers()
        if not self.head_only and body:
            self.wfile.write(body)

    def _go(self, location):
        self.extra.append(("Location", location))
        self._send(303, "")

    def _hidden(self):
        return '<input type="hidden" name="csrf" value="' + shown(self.csrf) + '">'

    def _html(self, title, main):
        logout = ""
        if self.user:
            logout = (
                f'<span class="hint">{shown(NAMES[self.user["name"]])}</span>'
                f'<form action="/logout" method="post">{self._hidden()}'
                '<button class="logout" type="submit">Выйти</button></form>'
            )
        return (f'<!doctype html><html lang="ru"><head><meta charset="utf-8">'
                f'<meta name="viewport" content="width=device-width,initial-scale=1">'
                f'<title>{shown(title)} · Нашлось!</title><link rel="icon" href="/found.svg" type="image/svg+xml">'
                f'<link rel="stylesheet" href="/cabinet.css"></head><body><header><div>'
                '<a class="brand" href="/"><img src="/found.svg" width="40" height="40" alt="">Нашлось!</a>'
                '<nav aria-label="Разделы"><a href="/">Карта</a><a href="/cabinet">Мои заявки</a>'
                f'<a href="/admin">Сотрудник</a>{logout}</nav></div></header><main>'
                f'<p class="eyebrow">Синеречье · учебное бюро</p><h1>{shown(title)}</h1>{main}</main></body></html>')

    def _error(self, err):
        if not hasattr(self, "extra"):
            self.extra = []
        link = '<a href="/login">Войти в демо</a> · <a href="/">Вернуться к карте</a>'
        self._send(err.code, self._html(
            HTTPStatus(err.code).phrase if err.code == 500 else "Не удалось выполнить действие",
            f'<div class="card error"><p>{shown(err.explanation)}</p><p>{link}</p></div>'
        ))

    def _form(self):
        if self.headers.get_content_type() != "application/x-www-form-urlencoded":
            raise RequestError(415, "Нужна обычная форма кабинета.")
        origin = self.headers.get("Origin")
        if ((origin and origin != "http://" + self.host)
                or self.headers.get("Sec-Fetch-Site") == "cross-site"):
            raise RequestError(403, "Форму нужно отправить с этой страницы.")
        length = self.headers.get("Content-Length", "")
        if not re.fullmatch(r"[0-9]{1,5}", length) or not (0 < int(length) <= MAX_FORM):
            raise RequestError(413, "Форма слишком большая.")
        try:
            data = parse_qs(self.rfile.read(int(length)).decode("utf-8"), keep_blank_values=True,
                            max_num_fields=8, encoding="utf-8", errors="strict")
        except (UnicodeError, ValueError):
            raise RequestError(400, "Некорректные поля формы.") from None
        token = data.get("csrf", [""])
        if len(token) != 1 or not TOKEN.fullmatch(token[0]) or not hmac.compare_digest(token[0], self._cookie("nashlos_csrf")):
            raise RequestError(403, "Форма устарела. Откройте страницу заново.")
        if any(len(v) != 1 for v in data.values()):
            raise RequestError(400, "Поля нельзя повторять.")
        return {k: v[0] for k, v in data.items()}

    def do_HEAD(self):
        self._serve(False)

    def do_GET(self):
        self._serve(False)

    def do_POST(self):
        self._serve(True)

    def _serve(self, post):
        try:
            self._gate()
            if not self.path.startswith("/") or self.path.startswith("//"):
                raise RequestError(400, "Некорректный локальный адрес.")
            route = urlsplit(self.path)
            try:
                query = parse_qs(route.query, keep_blank_values=True, max_num_fields=6)
            except ValueError:
                raise RequestError(400, "Слишком много параметров.") from None
            if post:
                form = self._form()
                with database(self.server.db) as con:
                    self._me(con)
                    self._post(con, route.path, form)
            elif route.path == "/" or self._asset(route.path):
                self._static(route.path)
            else:
                with database(self.server.db) as con:
                    self._me(con)
                    self._get(con, route.path, query)
        except RequestError as err:
            self._error(err)
        except (BrokenPipeError, TimeoutError, ConnectionResetError):
            return

    @staticmethod
    def _asset(path):
        return STATIC_PATH.fullmatch(path) is not None and not any(
            s.startswith(".") for s in path.split("/") if s
        ) and path.rsplit("/", 1)[-1].lower().endswith(
            (".html", ".css", ".js", ".webp", ".jpg", ".woff", ".svg", ".txt")
        )

    def _static(self, path):
        asset = STATIC / ("index.html" if path == "/" else path[1:])
        if not asset.is_file() or not asset.resolve().is_relative_to(STATIC):
            raise RequestError(404, "Такой страницы нет.")
        ctype = mimetypes.guess_type(asset.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or asset.suffix == ".js":
            ctype += "; charset=utf-8"
        self._send(200, asset.read_bytes(), ctype, sensitive=False)

    def _login(self, item="", *, staff=False):
        title = "Вход для сотрудника" if staff else "Вход в кабинет"
        card = '<p class="hint">Локальные учебные коды выдаются при первом запуске приложения. Настоящая учётная запись не нужна.</p>'
        return self._html(
            title,
            f'<div class="columns"><section class="card">{card}<form action="/login" method="post">{self._hidden()}'
            f'<input type="hidden" name="item" value="{shown(item)}">'
            f'<input type="hidden" name="dest" value="{"admin" if staff else "cabinet"}">'
            f'<label for="username">Учебное имя</label>'
            f'<input id="username" name="username" autocomplete="username" value="{"staff" if staff else "visitor-a"}" required maxlength="40">'
            '<label for="password">Код доступа</label>'
            '<input id="password" name="password" type="password" autocomplete="current-password" required maxlength="80">'
            '<p><button type="submit">Войти</button></p></form></section>'
            '<aside class="banner"><h2>Ничего не отправляется</h2><p>Вещи, город и заявки придуманы. '
            'Кабинет нужен, чтобы показать путь записи от создания до решения.</p></aside></div>'
        )

    def _get(self, con, path, query):
        q = lambda name: query.get(name, [""])[0]
        if path == "/login":
            num = str(item_number(q("item"))) if q("item") else ""
            self._send(200, self._login(num, staff=q("role") == "staff"))
        elif path == "/cabinet":
            if not self.user:
                self._go("/login")
                return
            self._require("visitor")
            self._send(200, self._cabinet(con))
        elif path == "/claim/new":
            num = item_number(q("item"))
            if not self.user:
                self._go(f"/login?item={num}")
                return
            self._require("visitor")
            self._send(200, self._new_claim(num))
        elif path == "/admin":
            if not self.user:
                self._go("/login?role=staff")
                return
            self._require("staff")
            self._send(200, self._admin(con, q("status")))
        elif re.fullmatch(r"/(?:claim|admin/claim)/[1-9][0-9]{0,8}", path):
            admin = path.startswith("/admin/")
            self._require("staff" if admin else "visitor")
            claim_id = int(path.rsplit("/", 1)[1])
            row = self._claim(con, claim_id, staff=admin)
            self._send(200, self._claim_page(con, row, admin))
        else:
            raise RequestError(404, "Такой страницы нет.")

    def _claim(self, con, claim_id, *, staff=False):
        if staff:
            row = con.execute("SELECT * FROM claims WHERE id=?", (claim_id,)).fetchone()
        else:
            row = con.execute("SELECT * FROM claims WHERE id=? AND owner=?", (claim_id,self.user["name"])).fetchone()
        if not row:
            raise RequestError(404, "Такой заявки нет.")
        return row

    def _cabinet(self, con):
        rows = con.execute("SELECT * FROM claims WHERE owner=? ORDER BY updated DESC,id DESC", (self.user["name"],))
        cards = "".join(self._summary(row, False) for row in rows)
        return self._html("Мои заявки",
            '<p class="hint">Записи сохранены локально. Только вы и сотрудник бюро видите вашу примету.</p>'
            '<p><a class="button" href="/#shelf">Выбрать вещь на карте</a></p>'
            + (f'<section class="data" aria-label="Мои учебные заявки">{cards}</section>' if cards else
               '<section class="card"><h2>Пока заявок нет</h2><p>Откройте находку на карте и нажмите «Подать учебную заявку».</p></section>'))

    def _admin(self, con, status):
        rows = con.execute("SELECT * FROM claims WHERE (?='' OR status=?) ORDER BY updated DESC,id DESC",
                           (status, status)) if status in STATUSES else con.execute(
                               "SELECT * FROM claims ORDER BY updated DESC,id DESC")
        cards = "".join(self._summary(row, True) for row in rows)
        filters = ' · '.join(f'<a href="/admin?status={key}">{label}</a>' for key, label in STATUSES.items())
        return self._html("Стол сотрудника",
            f'<p class="hint">Учебные заявки. Решение записывается в историю и сразу видно заявителю.</p>'
            f'<div class="banner"><a href="/admin">Все</a> · {filters}</div>'
            + (f'<section class="data" aria-label="Очередь заявок">{cards}</section>' if cards else
               '<div class="card"><h2>В этой очереди пусто</h2><p>Здесь появятся учебные заявки.</p></div>'))

    @staticmethod
    def _summary(row, admin):
        item = ITEMS[row["item"]]
        name = shown(item["name"])
        path = f'{"/admin" if admin else ""}/claim/{row["id"]}'
        owner = f' · {shown(NAMES[row["owner"]])}' if admin else ""
        return (f'<article class="card"><span class="label {row["status"]}">{STATUSES[row["status"]]}</span>'
                f'<h2><a href="{path}">№ {row["id"]} · {name}</a></h2>'
                f'<p>{shown(item["code"])} · {shown(item["place"])}{owner}</p></article>')

    def _new_claim(self, number):
        item = ITEMS[number]
        return self._html("Учебная заявка",
            f'<section class="card"><p class="selection"><b>{shown(item["name"])} · {shown(item["code"])}</b><br>'
            f'{shown(item["place"])} · {shown(item["date"])}</p>'
            f'<form action="/claim/new" method="post">{self._hidden()}'
            f'<input type="hidden" name="item" value="{number}">'
            '<label for="detail">Одна отличительная примета</label><p id="hint" class="hint">'
            'Например: под верхним клапаном вышита маленькая звезда. Не указывайте реальные имена, номера или адреса.</p>'
            '<textarea id="detail" name="detail" aria-describedby="hint" minlength="6" maxlength="150" required></textarea>'
            '<p><button type="submit">Отправить в учебное бюро</button></p></form></section>')

    def _claim_page(self, con, row, admin):
        item = ITEMS[row["item"]]
        state, n = row["status"], row["id"]
        question = (f'<h3>Что уточнить</h3><p>{shown(QUESTIONS.get(row["question"], ""))}</p>'
                    if row["question"] else "")
        reply = (f'<h3>Дополнение заявителя</h3><p class="case-text">{shown(row["response"])}</p>'
                 if row["response"] else "")
        actions = ""
        if admin and state in {"submitted", "needs_info"}:
            options = "".join(f'<option value="{key}">{shown(value)}</option>' for key, value in QUESTIONS.items())
            ask = (f'<form action="/admin/claim/{n}" method="post">{self._hidden()}'
                   f'<label for="question">Стандартный вопрос</label><select id="question" name="question">{options}</select>'
                   '<p><button class="secondary" name="action" value="ask">Запросить уточнение</button></p></form>'
                   if state == "submitted" else "")
            approve = '<button name="action" value="approve">Одобрить</button>' if state == "submitted" else ""
            actions = (f'<section class="card"><h2>Решение</h2>{ask}<form action="/admin/claim/{n}" method="post">'
                       f'{self._hidden()}<div class="actions">'
                       f'{approve}'
                       '<button name="action" value="reject" class="secondary">Отклонить</button></div></form></section>')
        elif not admin and state == "needs_info":
            actions = (f'<section class="card"><h2>Дополнить заявку</h2><form action="/claim/{n}/reply" method="post">'
                       f'{self._hidden()}<label for="response">Одна вымышленная деталь</label>'
                       '<textarea id="response" name="response" minlength="6" maxlength="150" required></textarea>'
                       '<p><button type="submit">Добавить примету</button></p></form></section>')
        history = con.execute("SELECT * FROM history WHERE claim=? ORDER BY id", (n,))
        log = "".join(f'<li><b>{shown(STATUS)}</b> · {shown(h["reason"])} <small>{shown(h["at"])}</small></li>'
                      for h in history if (STATUS := STATUSES.get(h["state"])))
        who = f'<p class="hint">Заявитель: {shown(NAMES[row["owner"]])}</p>' if admin else ""
        return self._html(
            f'Заявка № {n}',
            f'<section class="card"><span class="label {state}">{STATUSES[state]}</span>'
            f'<h2>{shown(item["name"])} · {shown(item["code"])}</h2>{who}'
            f'<h3>Отличительная примета</h3><p class="case-text">{shown(row["detail"])}</p>{question}{reply}</section>'
            f'{actions}<section class="card"><h2>История заявки</h2><ol class="history">{log}</ol></section>'
            f'<p><a href="{"/admin" if admin else "/cabinet"}">К списку заявок</a></p>'
        )

    def _post(self, con, path, form):
        if path == "/login":
            name, pw = form.get("username", ""), form.get("password", "")
            row = con.execute("SELECT * FROM users WHERE name=?", (name,)).fetchone() if len(name) <= 40 else None
            candidate = password_digest(pw, row["salt"] if row else "0"*32) if len(pw) <= 80 else ""
            if not row or not hmac.compare_digest(candidate, row["password"]):
                raise RequestError(401, "Учебное имя или код не совпали.")
            token = new_token()
            now = int(time.time())
            with tx(con):
                con.execute("DELETE FROM sessions WHERE expires<=?", (now,))
                old = self._cookie("nashlos_demo")
                if TOKEN.fullmatch(old):
                    con.execute("DELETE FROM sessions WHERE digest=?", (fingerprint(old),))
                con.execute("INSERT INTO sessions VALUES (?,?,?)", (fingerprint(token), name, now+SESSION_SECONDS))
            self.extra.append(("Set-Cookie", f"nashlos_demo={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={SESSION_SECONDS}"))
            # Redirect destinations are server-owned paths only.
            dest = "/admin" if row["role"] == "staff" else "/cabinet"
            number = form.get("item", "")
            if row["role"] == "visitor" and number:
                dest = f"/claim/new?item={item_number(number)}"
            self._go(dest)
        elif path == "/logout":
            raw = self._cookie("nashlos_demo")
            if TOKEN.fullmatch(raw):
                con.execute("DELETE FROM sessions WHERE digest=?", (fingerprint(raw),))
            self.extra.append(("Set-Cookie", "nashlos_demo=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"))
            self._go("/")
        elif path == "/claim/new":
            self._require("visitor")
            item = item_number(form.get("item", ""))
            note = validate_note(form.get("detail", ""))
            now = stamp()
            with tx(con):
                if con.execute("SELECT 1 FROM claims WHERE item=? AND status='approved'", (item,)).fetchone():
                    raise RequestError(409, "По этой учебной вещи уже принято решение.")
                try:
                    cur = con.execute("INSERT INTO claims(item,owner,detail,status,updated) VALUES (?,?,?,'submitted',?)",
                                      (item, self.user["name"], note, now))
                except sqlite3.IntegrityError:
                    raise RequestError(409, "У вас уже есть заявка на эту вещь. Проверьте кабинет.") from None
                n = cur.lastrowid
                trail(con, n, "submitted", "visitor", "Заявка создана", now)
            self._go(f"/claim/{n}")
        elif re.fullmatch(r"/claim/[1-9][0-9]{0,8}/reply", path):
            self._require("visitor")
            n = int(path.split("/")[2])
            with tx(con):
                row = self._claim(con, n)
                if row["status"] != "needs_info":
                    raise RequestError(409, "Уточнение по этой заявке сейчас не требуется.")
                response, now = validate_note(form.get("response", "")), stamp()
                con.execute("UPDATE claims SET status='submitted',response=?,updated=? WHERE id=?", (response,now,n))
                trail(con, n, "submitted", "visitor", "Добавлена ещё одна примета", now)
            self._go(f"/claim/{n}")
        elif re.fullmatch(r"/admin/claim/[1-9][0-9]{0,8}", path):
            self._require("staff")
            n = int(path.rsplit("/", 1)[1])
            action = form.get("action")
            if action not in {"ask", "approve", "reject"}:
                raise RequestError(400, "Выберите действие из списка.")
            now = stamp()
            with tx(con):
                row = self._claim(con, n, staff=True)
                if row["status"] not in {"submitted", "needs_info"} or (
                    row["status"] == "needs_info" and action != "reject"
                ):
                    raise RequestError(409, "Это действие сейчас недоступно.")
                if action == "ask":
                    template = form.get("question", "")
                    if template not in QUESTIONS:
                        raise RequestError(400, "Выберите стандартный вопрос.")
                    con.execute("UPDATE claims SET question=?,response=NULL,status='needs_info',updated=? WHERE id=?",
                                (template,now,n))
                    trail(con, n, "needs_info", "staff", "Сотрудник запросил уточнение", now)
                elif action == "reject":
                    con.execute("UPDATE claims SET status='rejected',updated=? WHERE id=?", (now,n))
                    trail(con, n, "rejected", "staff", "Сотрудник отклонил учебную заявку", now)
                else:
                    try:
                        con.execute("UPDATE claims SET status='approved',updated=? WHERE id=?", (now,n))
                    except sqlite3.IntegrityError:
                        raise RequestError(409, "Другая заявка по этой вещи уже одобрена.") from None
                    trail(con, n, "approved", "staff", "Сотрудник одобрил учебную заявку", now)
                    competing = con.execute(
                        "SELECT id FROM claims WHERE item=? AND id<>? AND status IN ('submitted','needs_info')",
                        (row["item"], n)
                    ).fetchall()
                    for other in competing:
                        con.execute("UPDATE claims SET status='rejected',updated=? WHERE id=?", (now,other["id"]))
                        trail(con, other["id"], "rejected", "system", "По вещи принято другое решение", now)
            self._go(f"/admin/claim/{n}")
        else:
            raise RequestError(404, "Такой страницы нет.")

def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--port", type=int, default=8080, help="local port (default 8080)")
    ns = args.parse_args()
    db = ROOT / "instance" / "demo.sqlite3"
    access = db.parent / "demo-access.txt"
    creds = initialize(db)
    if creds:
        fd = os.open(access, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            for name, secret in creds.items():
                print(f"{name}: {secret}", file=f)
        print(f"Локальные учебные коды: {access}")
    with LocalApp(ns.port, db) as server:
        print(f"Нашлось! http://127.0.0.1:{server.server_port}/  (только локально)", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            return

if __name__ == "__main__":
    main()
