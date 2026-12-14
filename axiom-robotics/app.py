"""AXIOM Robotics: localhost-only portfolio demo (Python stdlib)."""
from __future__ import annotations

import argparse
import hashlib
import hmac
import mimetypes
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from html import escape
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

HERE = Path(__file__).resolve().parent
CATALOG = HERE / "catalog"
MAX_FORM = 16384
SESSION_TTL = 8 * 3600
COOKIE = "axiom_demo_sid"
MODELS = {
    "AX-12": "Компактный промышленный робот",
    "AX-65": "Робот для обслуживания оборудования",
    "AX-210": "Робот тяжёлого класса",
    "AW-20": "Сварка",
    "AS-06": "Точная сборка",
    "AD-03": "Скоростная сортировка",
    "AC-08": "Коллаборативные операции",
    "AP-120": "Паллетирование",
}
STATES = {"received": "Получена", "review": "На рассмотрении", "ready": "Смета готова"}
NEXT = {"received": "review", "review": "ready"}
DEMO_USERS = (
    ("engineer", "Axiom-client-demo-83", "client"),
    ("planner", "Axiom-planner-demo-83", "client"),
    ("manager", "Axiom-manager-demo-83", "admin"),
)
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL,
 salt BLOB NOT NULL, digest BLOB NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('client','admin'))
);
CREATE TABLE IF NOT EXISTS sessions(
 token_hash BLOB PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users(id),
 expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS quotes(
 id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users(id),
 model TEXT NOT NULL, units INTEGER NOT NULL CHECK(units BETWEEN 1 AND 200),
 task TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('received','review','ready')),
 estimate INTEGER CHECK(estimate BETWEEN 1 AND 999999999),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((status = 'ready') = (estimate IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS quotes_owner ON quotes(owner, id);
CREATE TABLE IF NOT EXISTS quote_events(
 id INTEGER PRIMARY KEY, quote_id INTEGER NOT NULL REFERENCES quotes(id),
 actor INTEGER NOT NULL REFERENCES users(id), before TEXT, after TEXT NOT NULL,
 estimate INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


def digest_password(password, salt):
    return hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)


def digest_token(token):
    return hashlib.sha256(token.encode("ascii")).digest()


@contextmanager
def connect(path):
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def init_db(path: Path, seed: bool):
    path.parent.mkdir(parents=True, exist_ok=True)
    with connect(path) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(SCHEMA)
        if seed:
            for login, password, role in DEMO_USERS:
                if db.execute("SELECT 1 FROM users WHERE login = ?", (login,)).fetchone():
                    continue
                salt = secrets.token_bytes(16)
                db.execute(
                    "INSERT INTO users(login,salt,digest,role) VALUES(?,?,?,?)",
                    (login, salt, digest_password(password, salt), role),
                )


def auth(db, login, password):
    user = db.execute("SELECT * FROM users WHERE login=?", (login,)).fetchone()
    salt = user["salt"] if user else bytes(16)
    digest = digest_password(password, salt)
    return user if user and hmac.compare_digest(digest, user["digest"]) else None


def safe(v):
    return escape(str(v), quote=True)


def page(title, body, user=None):
    account = ""
    if user:
        account = (
            f'<span class="login-id">{safe(user["login"])}</span>'
            '<form class="inline" method="post" action="/logout"><button class="quiet">Выйти</button></form>'
        )
    return f"""<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark"><title>{safe(title)} · AXIOM Robotics</title>
<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/workbench.css"></head>
<body><a class="skip" href="#content">К содержанию</a>
<header class="top"><div class="wrap bar"><a class="brand" href="/"><i></i> AXIOM / ROBOTICS</a>
<nav aria-label="Основная навигация"><a href="/">Каталог</a><a href="/cabinet">Личный кабинет</a><a href="/admin">Для инженеров</a>{account}</nav></div></header>
<main id="content" class="wrap">{body}</main>
<footer class="wrap"><span>AXIOM · Локальный учебный стенд</span><span>Без платежей, писем и реальных контактов</span></footer>
</body></html>"""


def badge(status):
    return f'<span class="tag tag-{safe(status)}">{safe(STATES[status])}</span>'


def summary(q, admin=False):
    price = f'{q["estimate"]:,}'.replace(",", " ") + " ₽" if q["estimate"] is not None else "—"
    href = "/admin/quotes/" if admin else "/cabinet/quotes/"
    owner = f'<span class="muted">Сотрудник клиента: {safe(q["login"])}</span>' if admin else ""
    return f"""<li class="summary"><div class="summary-main"><span class="eyebrow">Проект #{q["id"]:04d}</span>
      <a class="model-link" href="{href}{q["id"]}">{safe(q["model"])} <span>× {q["units"]}</span></a>
      {owner}<span class="muted">{safe(q["created_at"])} UTC</span></div>
      <div class="summary-tail">{badge(q["status"])}<span class="amount">{safe(price)}</span></div></li>"""


class AppServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, db: Path, port: int, demo: bool):
        self.db_path = db
        self.demo = demo
        super().__init__(("127.0.0.1", port), Handler)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        # Request paths can contain user-supplied text; omit them from the demo log.
        return

    def host_ok(self):
        port = self.server.server_port
        valid = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if port == 80:
            valid.update(("127.0.0.1", "localhost"))
        return self.headers.get("Host") in valid

    def base_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "same-origin")

    def response(self, status, title, body, user=None, cookie=None):
        data = page(title, body, user).encode("utf-8")
        self.send_response(status)
        self.base_headers()
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(data)

    def problem(self, code, title, message, user=None):
        self.response(
            code, title,
            f'<div class="intro narrow"><span class="eyebrow">Сервис AXIOM</span><h1>{safe(title)}</h1>'
            f'<p>{safe(message)}</p><a class="button" href="/cabinet">В личный кабинет</a></div>', user,
        )

    def redirect(self, location, cookie=None):
        self.send_response(303)
        self.base_headers()
        self.send_header("Cache-Control", "no-store")
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()

    def session_token(self):
        try:
            c = SimpleCookie(self.headers.get("Cookie", ""))
            value = c[COOKIE].value if COOKIE in c else None
        except CookieError:
            return None
        return value if value and re.fullmatch(r"[A-Za-z0-9_-]{43}", value) else None

    def me(self, db):
        token = self.session_token()
        return db.execute(
            "SELECT u.id,u.login,u.role FROM sessions s JOIN users u ON s.owner=u.id "
            "WHERE s.token_hash=? AND s.expires>?",
            (digest_token(token), int(time.time())),
        ).fetchone() if token else None

    def protect(self, db, role, post=False):
        user = self.me(db)
        if not user:
            if post:
                self.problem(401, "Войдите в систему", "Сеанс истёк или ещё не был открыт.")
            else:
                model = parse_qs(urlsplit(self.path).query).get("model", [None])[0]
                target = "/login?view=admin" if role == "admin" else "/login"
                if role == "client" and model in MODELS:
                    target += f"?model={model}"
                self.redirect(target)
            return None
        if user["role"] != role:
            self.problem(403, "Доступ ограничен", "Этот экран предназначен для другой роли.", user)
            return None
        return user

    def login_page(self, view="client", error="", status=200, selected=None):
        admin = view == "admin"
        demo = (
            '<details class="creds"><summary>Тестовые учётные записи</summary>'
            '<dl><dt>Клиент</dt><dd>engineer / Axiom-client-demo-83</dd>'
            '<dt>Второй клиент</dt><dd>planner / Axiom-planner-demo-83</dd>'
            '<dt>Инженер AXIOM</dt><dd>manager / Axiom-manager-demo-83</dd></dl></details>'
            if self.server.demo else ""
        )
        alert = f'<p class="error" role="alert">{safe(error)}</p>' if error else ""
        keep = f'<input type="hidden" name="model" value="{safe(selected)}">' if selected in MODELS else ""
        self.response(
            status, "Вход", f"""<section class="intro narrow"><span class="eyebrow">Демо · Локальная сессия</span>
            <h1>{'Кабинет инженера' if admin else 'Личный кабинет'}</h1>
            <p>{'Рассматривайте проектные запросы и оформляйте учебные сметы.' if admin else 'Передайте задачу инженеру и отследите статус проекта.'}</p>
            </section><section class="panel narrow">{alert}
            <form method="post" action="/login">{keep}
              <label>Логин<input name="login" required maxlength="64" autocomplete="username"></label>
              <label>Пароль<input name="password" type="password" required maxlength="128" autocomplete="current-password"></label>
              <button>Войти</button>
            </form>{demo}</section>""",
        )

    def cabinet(self, db, user, selected=None):
        quotes = db.execute("SELECT * FROM quotes WHERE owner=? ORDER BY id DESC", (user["id"],)).fetchall()
        opts = "".join(
            f'<option value="{safe(model)}"{" selected" if model == selected else ""}>{safe(model)} · {safe(desc)}</option>'
            for model, desc in MODELS.items()
        )
        rows = "".join(summary(q) for q in quotes)
        self.response(
            200, "Личный кабинет", f"""<section class="intro"><span class="eyebrow">Проектирование роботизации</span>
            <h1>Запросить смету<span class="accent">.</span></h1>
            <p>Укажите модель, количество роботов и операцию. Инженер увидит запрос в рабочем журнале.</p></section>
            <div class="layout"><section class="panel"><h2>Новый проект</h2>
            <form method="post" action="/cabinet/quotes">
              <label>Модель робота<select name="model" required>{opts}</select></label>
              <label>Количество<input type="number" name="units" min="1" max="200" value="1" required></label>
              <label>Задача роботизации<textarea name="task" minlength="10" maxlength="1000" rows="5"
                placeholder="Например: укладывать коробки по 15 кг на поддон; две смены." required></textarea></label>
              <p class="muted">Используйте вымышленное описание. Реальные контакты не нужны.</p>
              <button>Отправить на расчёт</button>
            </form></section>
            <section class="panel"><h2>Мои проекты <span class="muted">· {len(quotes)}</span></h2>
            {'<ul class="summaries">' + rows + '</ul>' if rows else '<p class="empty">Здесь появятся отправленные запросы, их статус и сумма сметы.</p>'}
            </section></div>""", user,
        )

    def admin(self, db, user):
        quotes = db.execute(
            "SELECT q.*,u.login FROM quotes q JOIN users u ON u.id=q.owner ORDER BY q.id DESC"
        ).fetchall()
        counters = "".join(
            f'<div class="metric"><strong>{sum(q["status"] == k for q in quotes)}</strong><span>{safe(v)}</span></div>'
            for k, v in STATES.items()
        )
        rows = "".join(summary(q, True) for q in quotes)
        self.response(
            200, "Кабинет инженера", f"""<section class="intro"><span class="eyebrow">Только для инженеров</span>
            <h1>Журнал проектов<span class="accent">.</span></h1><p>Входящие запросы на промышленную роботизацию.</p></section>
            <div class="metrics">{counters}</div><section class="panel"><h2>Все проекты</h2>
            {'<ul class="summaries">' + rows + '</ul>' if rows else '<p class="empty">На стенд ещё не поступало запросов.</p>'}</section>""",
            user,
        )

    def detail(self, db, user, quote_id, admin):
        if admin:
            q = db.execute(
                "SELECT q.*,u.login FROM quotes q JOIN users u ON q.owner=u.id WHERE q.id=?", (quote_id,)
            ).fetchone()
        else:
            q = db.execute("SELECT * FROM quotes WHERE id=? AND owner=?", (quote_id, user["id"])).fetchone()
        if not q:
            self.problem(404, "Проект не найден", "Проверьте номер проекта.", user)
            return
        events = db.execute(
            "SELECT e.*,u.login FROM quote_events e JOIN users u ON e.actor=u.id WHERE quote_id=? ORDER BY e.id",
            (quote_id,),
        ).fetchall()
        timeline = "".join(
            f'<li>{badge(e["after"])} <span>{safe(e["created_at"])} UTC'
            + (f' · {safe(e["login"])}' if admin else "") + "</span></li>"
            for e in events
        )
        controls = ""
        if admin and q["status"] in NEXT:
            next_status = NEXT[q["status"]]
            amount = (
                '<label>Итоговая смета, ₽<input type="number" name="estimate" required min="1" max="999999999"></label>'
                if next_status == "ready" else ""
            )
            controls = (
                f'<form method="post" action="/admin/quotes/{q["id"]}"><input type="hidden" name="status" value="{next_status}">'
                + amount + f'<button>{"Передать клиенту смету" if next_status == "ready" else "Взять на рассмотрение"}</button></form>'
            )
        amount = f'<p class="estimate">{q["estimate"]:,} ₽</p>'.replace(",", " ") if q["estimate"] is not None else ""
        go_back = "/admin" if admin else "/cabinet"
        self.response(
            200, "Проект", f"""<section class="intro"><a href="{go_back}" class="back">К списку проектов</a>
            <span class="eyebrow">Заявка #{q['id']:04d}</span><h1>{safe(q['model'])} × {q['units']}</h1></section>
            <div class="layout"><section class="panel"><h2>Задача</h2><p class="task">{safe(q["task"])}</p>
            {badge(q["status"])}{amount}{controls}</section>
            <section class="panel"><h2>История проекта</h2><ol class="events">{timeline}</ol></section></div>""", user,
        )

    def static(self, path):
        try:
            rel = unquote(path).lstrip("/") or "index.html"
            if any(part.startswith(".") for part in rel.split("/")) or "\\" in rel or "\x00" in rel:
                raise ValueError
            p = (CATALOG / rel).resolve()
            if not p.is_relative_to(CATALOG) or not p.is_file():
                raise ValueError
            data = p.read_bytes()
        except (ValueError, OSError):
            self.problem(404, "Страница не найдена", "Вернитесь в каталог.")
            return
        self.send_response(200)
        self.base_headers()
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
        kind = {".wasm": "application/wasm", ".js": "text/javascript", ".css": "text/css"}.get(p.suffix)
        self.send_header("Content-Type", kind or mimetypes.guess_type(p.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.host_ok():
            self.problem(400, "Только локальный адрес", "Откройте приложение через 127.0.0.1.")
            return
        url = urlsplit(self.path)
        path = url.path
        if path == "/login":
            with connect(self.server.db_path) as db:
                user = self.me(db)
                if user:
                    self.redirect("/admin" if user["role"] == "admin" else "/cabinet")
                    return
            params = parse_qs(url.query)
            self.login_page(params.get("view", ["client"])[0], selected=params.get("model", [None])[0])
            return
        match = re.fullmatch(r"/(cabinet|admin)/quotes/([1-9]\d{0,11})", path)
        if path in {"/cabinet", "/admin"} or match:
            admin = path.startswith("/admin")
            with connect(self.server.db_path) as db:
                user = self.protect(db, "admin" if admin else "client")
                if user is None:
                    return
                if match:
                    self.detail(db, user, int(match[2]), admin)
                elif admin:
                    self.admin(db, user)
                else:
                    self.cabinet(db, user, parse_qs(url.query).get("model", [None])[0])
            return
        self.static(path)

    def form(self):
        if self.headers.get_content_type() != "application/x-www-form-urlencoded":
            self.problem(415, "Формат не поддерживается", "Отправьте форму из браузера.")
            return None
        try:
            n = int(self.headers.get("Content-Length", ""))
            if not 0 < n <= MAX_FORM:
                raise ValueError
            values = parse_qs(self.rfile.read(n).decode("utf-8"), keep_blank_values=True,
                              encoding="utf-8", errors="strict", max_num_fields=8)
            if any(len(v) != 1 for v in values.values()):
                raise ValueError
        except (UnicodeError, ValueError):
            self.problem(400, "Неверный запрос", "Не удалось прочитать поля формы.")
            return None
        return {k: v[0] for k, v in values.items()}

    def do_POST(self):
        if not self.host_ok():
            self.problem(400, "Только локальный адрес", "Откройте приложение через 127.0.0.1.")
            return
        if (self.headers.get("Origin") != f'http://{self.headers["Host"]}'
                or self.headers.get("Sec-Fetch-Site") == "cross-site"):
            self.problem(403, "Запрос отклонён", "Действия принимаются только с этого локального сайта.")
            return
        path = urlsplit(self.path).path
        if path == "/logout":
            token = self.session_token()
            if token:
                with connect(self.server.db_path) as db:
                    db.execute("DELETE FROM sessions WHERE token_hash=?", (digest_token(token),))
            self.redirect("/login", f"{COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict")
            return
        form = self.form()
        if form is None:
            return
        if path == "/login":
            login, password = form.get("login", "").strip(), form.get("password", "")
            selected = form.get("model")
            if not login or len(login) > 64 or not password or len(password) > 128:
                self.login_page(error="Проверьте логин и пароль.", status=401, selected=selected)
                return
            with connect(self.server.db_path) as db:
                user = auth(db, login, password)
                if user:
                    token = secrets.token_urlsafe(32)
                    old = self.session_token()
                    if old:
                        db.execute("DELETE FROM sessions WHERE token_hash=?", (digest_token(old),))
                    now = int(time.time())
                    db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
                    db.execute("INSERT INTO sessions(token_hash,owner,expires) VALUES(?,?,?)",
                               (digest_token(token), user["id"], now + SESSION_TTL))
            if user:
                landing = "/admin" if user["role"] == "admin" else "/cabinet"
                if user["role"] == "client" and selected in MODELS:
                    landing += f"?model={selected}"
                self.redirect(landing,
                              f"{COOKIE}={token}; Max-Age={SESSION_TTL}; Path=/; HttpOnly; SameSite=Strict")
            else:
                self.login_page(error="Проверьте логин и пароль.", status=401, selected=selected)
            return
        if path == "/cabinet/quotes":
            with connect(self.server.db_path) as db:
                user = self.protect(db, "client", post=True)
                if user is None:
                    return
                model, units, task = form.get("model"), form.get("units", ""), form.get("task", "").strip()
                if (model not in MODELS or not re.fullmatch(r"[0-9]{1,3}", units)
                        or not 1 <= int(units) <= 200 or not 10 <= len(task) <= 1000):
                    self.problem(422, "Проверьте данные", "Выберите модель, количество от 1 до 200 и укажите задачу длиной 10–1000 знаков.", user)
                    return
                sid = db.execute(
                    "INSERT INTO quotes(owner,model,units,task,status) VALUES(?,?,?,?,'received')",
                    (user["id"], model, int(units), task),
                ).lastrowid
                db.execute(
                    "INSERT INTO quote_events(quote_id,actor,after) VALUES(?,?,'received')",
                    (sid, user["id"]),
                )
            self.redirect(f"/cabinet/quotes/{sid}")
            return
        match = re.fullmatch(r"/admin/quotes/([1-9]\d{0,11})", path)
        if match:
            sid = int(match[1])
            with connect(self.server.db_path) as db:
                user = self.protect(db, "admin", post=True)
                if user is None:
                    return
                db.execute("BEGIN IMMEDIATE")
                row = db.execute("SELECT status FROM quotes WHERE id=?", (sid,)).fetchone()
                if not row:
                    self.problem(404, "Проект не найден", "Проверьте номер проекта.", user)
                    return
                before, after = row["status"], form.get("status")
                if after is None or NEXT.get(before) != after:
                    self.problem(409, "Недопустимый переход", "Откройте журнал и обновите карточку.", user)
                    return
                estimate = None
                if after == "ready":
                    raw = form.get("estimate", "")
                    if not re.fullmatch(r"[0-9]{1,9}", raw) or not 1 <= int(raw) <= 999999999:
                        self.problem(422, "Нужна итоговая смета", "Укажите целую положительную сумму в рублях.", user)
                        return
                    estimate = int(raw)
                db.execute("UPDATE quotes SET status=?,estimate=? WHERE id=?", (after, estimate, sid))
                db.execute(
                    "INSERT INTO quote_events(quote_id,actor,before,after,estimate) VALUES(?,?,?,?,?)",
                    (sid, user["id"], before, after, estimate),
                )
            self.redirect(f"/admin/quotes/{sid}")
            return
        self.problem(404, "Страница не найдена", "Вернитесь в кабинет.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8081)
    parser.add_argument("--db", type=Path, default=HERE / "var" / "axiom-demo.sqlite3")
    parser.add_argument("--demo", action="store_true", help="add fictional sample logins to the local database")
    options = parser.parse_args()
    init_db(options.db, options.demo)
    with AppServer(options.db, options.port, options.demo) as server:
        print(f"AXIOM Robotics — http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
