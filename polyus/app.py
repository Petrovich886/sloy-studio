"""Полюс: local, offline portfolio demonstration. Python 3.10+."""
from __future__ import annotations

import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
from hashlib import sha256, scrypt
from hmac import compare_digest
from html import escape
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, unquote, urlsplit


ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
SCHEMA = ROOT / "schema.sql"
PORT = 8766
LIFETIME = 6 * 60 * 60
STATES = {"draft": "Черновик", "published": "Опубликовано", "cancelled": "Отменено"}
TRANSITIONS = {"draft": ("draft", "published"), "published": ("published", "cancelled"),
               "cancelled": ("cancelled",)}
LOCATIONS = {
    "teriberka": ("Териберка", "Кольский полуостров", "Europe/Moscow", 0),
    "murmansk": ("Мурманск", "Кольский залив", "Europe/Moscow", 1),
    "arkhangelsk": ("Архангельск", "Северная Двина", "Europe/Moscow", 2),
    "petrozavodsk": ("Петрозаводск", "Карелия", "Europe/Moscow", 3),
    "salekhard": ("Салехард", "Ямал", "Asia/Yekaterinburg", 4),
    "norilsk": ("Норильск", "Таймыр", "Asia/Krasnoyarsk", 5),
    "yakutsk": ("Якутск", "Якутия", "Asia/Yakutsk", 6),
    "anadyr": ("Анадырь", "Чукотка", "Asia/Anadyr", 7),
    "tromso": ("Тромсё", "Норвегия", "Europe/Oslo", 8),
    "reykjavik": ("Рейкьявик", "Исландия", "Atlantic/Reykjavik", 9),
    "yellowknife": ("Йеллоунайф", "Канада", "America/Yellowknife", 10),
    "fairbanks": ("Фэрбанкс", "Аляска", "America/Anchorage", 11),
}
LOGIN_ROLES = {"observer": "visitor", "observer2": "visitor", "editor": "admin"}
HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; "
        "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    ),
    "Cache-Control": "no-store",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
STATIC_TYPES = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8", ".webp": "image/webp",
    ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
    ".woff": "font/woff", ".json": "application/json",
    ".txt": "text/plain; charset=utf-8",
}
STATUS_TITLE = {
    400: "Неверный запрос", 401: "Войдите в аккаунт", 403: "Нет доступа",
    404: "Ничего не найдено", 409: "Данные изменились", 413: "Форма слишком большая",
    415: "Неверный формат формы", 422: "Проверьте поля формы",
}
DUMMY_SALT = b"polyus-demo-salt"


class Problem(Exception):
    def __init__(self, status: int, detail: str):
        self.status, self.detail = status, detail


def db_open(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA busy_timeout = 5000")
    return db


def password_hash(password: str, salt: bytes) -> bytes:
    return scrypt(password.encode("utf-8"), salt=salt, n=1 << 14, r=8, p=1, dklen=32)


def initialize(path: Path, logins: dict[str, str] | None = None) -> dict[str, str]:
    """Create demo data on an empty DB. Print generated passwords once via main()."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(db_open(path)) as db:
        db.executescript(SCHEMA.read_text(encoding="utf-8"))
        with db:
            if db.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                return {}
            issued = logins if logins is not None else {
                name: secrets.token_urlsafe(13) for name in LOGIN_ROLES
            }
            if set(issued) != set(LOGIN_ROLES):
                raise ValueError("Invalid fixture account keys")
            for name, role in LOGIN_ROLES.items():
                salt = secrets.token_bytes(16)
                db.execute("INSERT INTO users (username, role, salt, verifier) VALUES (?, ?, ?, ?)",
                           (name, role, salt, password_hash(issued[name], salt)))
            today = datetime.now(timezone.utc).replace(tzinfo=None, hour=20, minute=0, second=0, microsecond=0)
            rows = [
                ("teriberka", 2, "Берег, белое и зелёное", "Учебное ночное окно. Проверьте, как меняется заметка в вашем плане.", "published"),
                ("tromso", 3, "Над фьордом", "Иллюстрация на сайте не отражает реальную погоду.", "published"),
                ("norilsk", 4, "Кадр над плато", "Черновик редактора, посетителям не виден.", "draft"),
                ("murmansk", 5, "Вечер над заливом", "Учебный маршрут снят с публикации; это не сообщение о реальных условиях.", "cancelled"),
            ]
            for key, day, title, note, status in rows:
                start = today + timedelta(days=day)
                db.execute("""INSERT INTO windows
                    (place, starts, ends, title, note, status) VALUES (?, ?, ?, ?, ?, ?)""",
                    (key, start.isoformat(timespec="minutes"), (start + timedelta(hours=3)).isoformat(timespec="minutes"),
                     title, note, status))
        return issued


def fmt_time(value: str) -> str:
    return datetime.fromisoformat(value).strftime("%d.%m.%Y · %H:%M")


def esc(value) -> str:
    return escape(str(value), quote=True)


def field(fields: dict, key: str) -> str:
    return fields.get(key, "")


def window_fields(fields: dict) -> tuple[str, str, str, str, str]:
    place = field(fields, "place")
    title, note = field(fields, "title").strip(), field(fields, "note").strip()
    if place not in LOCATIONS:
        raise Problem(422, "Выберите место из списка.")
    if not 3 <= len(title) <= 80 or len(note) > 360:
        raise Problem(422, "Название должно содержать 3–80 символов, заметка — не более 360.")
    datetimes = []
    for key in ("starts", "ends"):
        val = field(fields, key)
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}", val):
            raise Problem(422, "Укажите дату и время начала и конца.")
        try:
            parsed = datetime.fromisoformat(val)
            if not 2020 <= parsed.year <= 2100:
                raise ValueError
        except ValueError:
            raise Problem(422, "Проверьте календарную дату и время (2020–2100).") from None
        datetimes.append(parsed)
    start, end = datetimes
    if not timedelta(minutes=15) <= end - start <= timedelta(hours=24):
        raise Problem(422, "Конец должен быть позже начала. Длина окна: от 15 минут до суток.")
    return place, start.isoformat(timespec="minutes"), end.isoformat(timespec="minutes"), title, note


def token() -> str:
    return secrets.token_urlsafe(32)


def digest(value: str) -> str:
    return sha256(value.encode("utf-8")).hexdigest()


def cookie_line(name: str, value: str, path="/", age=LIFETIME) -> str:
    return f"{name}={value}; Path={path}; Max-Age={age}; HttpOnly; SameSite=Strict"


def csrf_input(value: str) -> str:
    return f'<input type="hidden" name="csrf" value="{esc(value)}">'


def layout(title: str, body: str, user=None, tagline="Локальное учебное демо") -> str:
    login = ('<a href="/login">Войти</a>' if user is None else
             f'<form class="inline" method="post" action="/logout">{csrf_input(user["csrf"])}'
             '<button class="text-btn" type="submit">Выйти</button></form>')
    return f'''<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)} · Полюс</title><link rel="icon" href="/mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="/polar.css"><link rel="stylesheet" href="/plans.css"></head>
<body class="plans-page"><a class="skip" href="#content">К содержанию</a>
<header class="pl-head"><a class="pl-brand" href="/"><img src="/mark.svg" alt="" width="28" height="28">ПОЛЮС</a>
<nav class="pl-nav" aria-label="План наблюдений"><a href="/windows">Окна</a><a href="/account">Мои планы</a>
<a href="/admin">Редактор</a>{login}</nav></header>
<main id="content" class="pl-shell"><section class="pl-intro"><p class="kicker">{esc(tagline)}</p><h1>{esc(title)}</h1></section>{body}</main>
<footer class="pl-foot"><a href="/">На главную · панорамы и фотоохота</a><p>Планы не являются прогнозом. Никаких рассылок и реальных бронирований.</p></footer>
</body></html>'''


def state_badge(state: str) -> str:
    return f'<span class="pl-state pl-{esc(state)}">{esc(STATES[state])}</span>'


def window_card(row, action="", status=True) -> str:
    loc, region, zone, image = LOCATIONS[row["place"]]
    details = (f'<time datetime="{esc(row["starts"])}">{fmt_time(row["starts"])}</time>'
               f' <span>—</span> <time datetime="{esc(row["ends"])}">{fmt_time(row["ends"])}</time>')
    return f'''<article class="pl-card" data-window="{row["id"]}">
    <img class="pl-thumb" src="/media/thumb/{image}.webp" alt="" width="384" height="218">
    <div class="pl-content"><p class="pl-meta">{esc(loc)} · {esc(region)}</p><h2>{esc(row["title"])}</h2>
    <p class="pl-time">{details}</p><p class="pl-meta">Местное время · {esc(zone)}</p>
    {state_badge(row["status"]) if status else ""}<p class="pl-note">{esc(row["note"])}</p>{action}</div></article>'''


def local_options(selected="") -> str:
    return "".join(f'<option value="{key}"{" selected" if selected==key else ""}>{esc(value[0])}</option>'
                   for key, value in LOCATIONS.items())


def edit_window_form(user, row=None) -> str:
    v = (lambda key: esc(row[key]) if row is not None else "")
    action = f'/admin/windows/{row["id"]}' if row is not None else "/admin/windows"
    fields = f'''{csrf_input(user["csrf"])}
    <label>Место<select name="place" required>{local_options(row["place"] if row is not None else "")}</select></label>
    <label>Название<input name="title" value="{v("title")}" minlength="3" maxlength="80" required></label>
    <div class="pl-times"><label>Начало, местное<input type="datetime-local" name="starts" value="{v("starts")}" required></label>
    <label>Конец, местное<input type="datetime-local" name="ends" value="{v("ends")}" required></label></div>
    <label>Заметка<textarea name="note" rows="3" maxlength="360">{v("note")}</textarea></label>'''
    if row is not None:
        allowed = "".join(f'<option value="{s}"{" selected" if row["status"]==s else ""}>{STATES[s]}</option>'
                          for s in TRANSITIONS[row["status"]])
        fields += (f'<input type="hidden" name="revision" value="{row["revision"]}">'
                   f'<label>Статус<select name="status">{allowed}</select></label>')
        button = "Сохранить изменения"
    else:
        fields += '<p class="pl-meta">Новое окно сохраняется как черновик. Посетители увидят его после публикации.</p>'
        button = "Создать черновик"
    return f'<form class="pl-form" method="post" action="{action}">{fields}<button class="pl-primary">{button}</button></form>'


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, db_path: Path, port: int = PORT):
        self.db_path = db_path
        super().__init__(("127.0.0.1", port), Handler)


class Handler(BaseHTTPRequestHandler):
    server: LocalServer

    def log_message(self, *_):
        # Do not record account names, IDs, form data or URLs from this local demo.
        pass

    def respond(self, status: int, body: str | bytes = "", mime="text/html; charset=utf-8", extra=()):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        for key, val in HEADERS.items():
            self.send_header(key, val)
        for key, val in extra:
            self.send_header(key, val)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def redirect(self, location: str, cookies=()):
        self.respond(303, extra=[("Location", location), *(("Set-Cookie", c) for c in cookies)])

    def host_check(self):
        allowed = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        host = self.headers.get("Host", "").lower()
        if self.headers.get_all("Host", []) != [self.headers.get("Host")] or host not in allowed:
            raise Problem(400, "Открывайте демонстрацию только на локальном адресе из инструкции.")
        if self.command == "POST":
            origin = self.headers.get("Origin")
            if (origin and origin.lower() != f"http://{host}") or self.headers.get("Sec-Fetch-Site") == "cross-site":
                raise Problem(403, "Действие доступно только с этой страницы.")

    def cookies(self):
        try:
            return SimpleCookie(self.headers.get("Cookie", ""))
        except CookieError:
            return SimpleCookie()

    def login_page(self, *, where="/account", status=200, error=""):
        csrf = token()
        labels = '<p class="pl-summary">Локальные учебные аккаунты показаны в терминале при первом запуске.</p>'
        message = f'<p class="pl-error" role="alert">{esc(error)}</p>' if error else ""
        body = f'''{labels}<section class="pl-formbox">{message}<form class="pl-form" action="/login" method="post">
        {csrf_input(csrf)}<input type="hidden" name="where" value="{esc(where)}">
        <label>Пользователь<input name="username" maxlength="32" autocomplete="username" required></label>
        <label>Пароль<input name="password" type="password" maxlength="128" autocomplete="current-password" required></label>
        <button class="pl-primary">Войти</button></form></section>'''
        self.respond(status, layout("Вход в Полюс", body), extra=[
            ("Set-Cookie", cookie_line("polyus_login", csrf, path="/login", age=900))
        ])

    def get_user(self, db):
        cookie = self.cookies().get("polyus_sid")
        if cookie is None or not re.fullmatch(r"[A-Za-z0-9_-]{43}", cookie.value):
            return None
        return db.execute("""SELECT u.id, u.username, u.role, s.csrf FROM sessions s
            JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expiry>?""",
                          (digest(cookie.value), int(time.time()))).fetchone()

    def data(self) -> dict:
        if self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length", [])) != 1:
            raise Problem(400, "Не удалось прочитать форму.")
        if self.headers.get_content_type() != "application/x-www-form-urlencoded":
            raise Problem(415, "Этот адрес принимает только обычную форму.")
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Problem(400, "Не удалось прочитать форму.") from None
        if not 0 < length <= 8192:
            raise Problem(413, "Слишком большая или пустая форма.")
        try:
            raw = self.rfile.read(length).decode("utf-8", errors="strict")
            data = parse_qs(raw, keep_blank_values=True, max_num_fields=20, errors="strict")
        except (UnicodeError, ValueError):
            raise Problem(400, "Не удалось разобрать форму.") from None
        if any(len(v) != 1 for v in data.values()):
            raise Problem(400, "В форме встречаются повторяющиеся поля.")
        return {k: v[0] for k, v in data.items()}

    def read(self, db, path: str, query: str, user):
        if path == "/login":
            target = (parse_qs(query, max_num_fields=5).get("to") or [""])[0]
            return self.login_page(where="/admin" if target == "admin" else "/account")
        if path == "/windows":
            place = (parse_qs(query, max_num_fields=5).get("place") or [""])[0]
            if place and place not in LOCATIONS:
                raise Problem(422, "Такого места нет в атласе.")
            rows = db.execute("""SELECT * FROM windows WHERE status='published'
                 AND (?='' OR place=?) ORDER BY starts, id""", (place,place)).fetchall()
            saved = set()
            if user and user["role"] == "visitor":
                saved = {r["window_id"] for r in db.execute("SELECT window_id FROM plans WHERE user_id=?", (user["id"],))}
            cards = []
            for row in rows:
                action = ""
                if not user:
                    action = '<a class="pl-primary" href="/login">Войти и сохранить</a>'
                elif user["role"] == "visitor":
                    action = ('<a class="pl-primary ghost" href="/account">Уже в моих планах</a>' if row["id"] in saved
                              else f'<form method="post" action="/plans">{csrf_input(user["csrf"])}<input type="hidden"'
                              f' name="window" value="{row["id"]}"><button class="pl-primary">Сохранить план</button></form>')
                cards.append(window_card(row, action, status=False))
            body = '<p class="pl-summary">Выберите место и сохраните вымышленное окно наблюдения. Здесь нет живых данных о погоде или сиянии.</p>'
            body += f'''<form method="get" action="/windows" class="pl-filter">
            <label>Место наблюдения<select name="place"><option value="">Все места</option>{local_options(place)}</select></label>
            <button class="pl-primary ghost">Показать окна</button></form>'''
            body += '<div class="pl-grid">' + "".join(cards) + "</div>" if cards else '<p class="empty">Нет опубликованных окон.</p>'
            return self.respond(200, layout("Окна наблюдения", body, user))
        if path == "/account":
            if not user:
                return self.redirect("/login")
            if user["role"] != "visitor":
                raise Problem(403, "Планы доступны только посетителю. Для редактора есть отдельный раздел.")
            rows = db.execute("""SELECT w.*, p.id AS plan_id FROM plans p JOIN windows w ON w.id=p.window_id
                              WHERE p.user_id=? AND w.status IN ('published','cancelled')
                              ORDER BY w.starts, w.id""", (user["id"],)).fetchall()
            cards = [
                window_card(r, f'<form method="post" action="/plans/{r["plan_id"]}/remove">'
                               f'{csrf_input(user["csrf"])}<button class="pl-primary ghost">Убрать из планов</button></form>')
                for r in rows
            ]
            body = '<p class="pl-summary">Здесь только ваши планы. Изменения редактора, в том числе отмена, отображаются сразу.</p>'
            body += ('<div class="pl-grid">' + "".join(cards) + "</div>" if cards else
                     '<div class="empty"><p>Список пока пуст.</p><a class="pl-primary" href="/windows">Выбрать окно</a></div>')
            return self.respond(200, layout("Мои планы", body, user))
        if path == "/admin":
            if not user:
                return self.redirect("/login?to=admin")
            if user["role"] != "admin":
                raise Problem(403, "Этот раздел доступен только редактору.")
            rows = db.execute("SELECT * FROM windows ORDER BY starts, id").fetchall()
            admin_rows = []
            for row in rows:
                watchers = db.execute("SELECT count(*) FROM plans WHERE window_id=?", (row["id"],)).fetchone()[0]
                admin_rows.append(f'<details class="pl-edit"><summary>{esc(row["title"])} {state_badge(row["status"])}'
                                  f'<span class="pl-meta">{esc(LOCATIONS[row["place"]][0])} · планов: {watchers}</span>'
                                  f'</summary>{edit_window_form(user,row)}</details>')
            body = '<p class="pl-summary">Создавайте учебные окна, публикуйте их и сообщайте о переменах заметкой. Отмена сохраняется в планах посетителей.</p>'
            body += f'<div class="pl-admin"><section class="pl-formbox"><h2>Новое окно</h2>{edit_window_form(user)}</section>'
            body += '<section><h2 class="pl-subtitle">Все окна</h2>' + "".join(admin_rows) + '</section></div>'
            return self.respond(200, layout("Редактор окон", body, user))
        self.static_file(path)

    def write(self, db, path: str, user):
        fields = self.data()
        csrf = field(fields, "csrf")
        if path == "/login":
            expected = self.cookies().get("polyus_login")
            if expected is None or not re.fullmatch(r"[A-Za-z0-9_-]{43}", csrf) or not compare_digest(expected.value, csrf):
                raise Problem(403, "Страница входа устарела. Откройте её заново.")
            name, password = field(fields, "username").lower().strip(), field(fields, "password")
            target = "/admin" if field(fields, "where") == "/admin" else "/account"
            entry = db.execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
            calculated = password_hash(password[:128], entry["salt"] if entry else DUMMY_SALT)
            if not entry or len(password) > 128 or not compare_digest(calculated, entry["verifier"]):
                return self.login_page(where=target, status=401, error="Имя пользователя или пароль не подходят.")
            t, now = token(), int(time.time())
            old = self.cookies().get("polyus_sid")
            with db:
                db.execute("DELETE FROM sessions WHERE expiry<=?", (now,))
                if old:
                    db.execute("DELETE FROM sessions WHERE id=?", (digest(old.value),))
                db.execute("INSERT INTO sessions(id,user_id,csrf,expiry) VALUES (?,?,?,?)",
                           (digest(t), entry["id"], token(), now+LIFETIME))
            return self.redirect("/admin" if entry["role"] == "admin" else "/account",
                                 [cookie_line("polyus_sid", t), cookie_line("polyus_login", "", path="/login", age=0)])
        if not user:
            raise Problem(401, "Сначала войдите в аккаунт.")
        if not re.fullmatch(r"[A-Za-z0-9_-]{43}", csrf) or not compare_digest(user["csrf"], csrf):
            raise Problem(403, "Форма устарела. Обновите страницу и повторите действие.")
        if path == "/logout":
            session = self.cookies().get("polyus_sid")
            with db:
                db.execute("DELETE FROM sessions WHERE id=?", (digest(session.value),))
            return self.redirect("/", [cookie_line("polyus_sid", "", age=0)])
        remove = re.fullmatch(r"/plans/([0-9]{1,9})/remove", path)
        if path == "/plans" or remove:
            if user["role"] != "visitor":
                raise Problem(403, "Только посетитель может сохранять планы.")
            with db:
                db.execute("BEGIN IMMEDIATE")
                if remove:
                    result = db.execute("DELETE FROM plans WHERE id=? AND user_id=?", (int(remove[1]), user["id"]))
                    if not result.rowcount:
                        raise Problem(404, "План не найден.")
                else:
                    window = field(fields, "window")
                    if not re.fullmatch(r"[0-9]{1,9}", window):
                        raise Problem(422, "Не выбрано окно наблюдения.")
                    exists = db.execute("SELECT 1 FROM windows WHERE id=? AND status='published'", (int(window),)).fetchone()
                    if not exists:
                        raise Problem(404, "Это окно больше недоступно для сохранения.")
                    db.execute("INSERT OR IGNORE INTO plans (user_id,window_id) VALUES (?,?)", (user["id"], int(window)))
            return self.redirect("/account")
        edit = re.fullmatch(r"/admin/windows/([0-9]{1,9})", path)
        if path == "/admin/windows" or edit:
            if user["role"] != "admin":
                raise Problem(403, "Только редактор может менять окна.")
            vals = window_fields(fields)
            with db:
                db.execute("BEGIN IMMEDIATE")
                if edit:
                    cur = db.execute("SELECT status,revision FROM windows WHERE id=?", (int(edit[1]),)).fetchone()
                    if cur is None:
                        raise Problem(404, "Окно не найдено.")
                    if str(cur["revision"]) != field(fields, "revision"):
                        raise Problem(409, "Окно уже изменилось. Обновите страницу перед сохранением.")
                    status = field(fields, "status")
                    if status not in TRANSITIONS[cur["status"]]:
                        raise Problem(422, "Так изменить статус окна нельзя.")
                    db.execute("""UPDATE windows SET place=?,starts=?,ends=?,title=?,note=?,status=?,
                                  revision=revision+1 WHERE id=?""", (*vals, status, int(edit[1])))
                else:
                    db.execute("INSERT INTO windows (place,starts,ends,title,note) VALUES (?,?,?,?,?)", vals)
            return self.redirect("/admin")
        raise Problem(404, "Такого действия нет.")

    def static_file(self, path):
        relative = path.lstrip("/") if path != "/" else "index.html"
        candidate = SITE / relative
        physical = candidate.resolve()
        if (not physical.is_relative_to(SITE) or not physical.is_file() or
                any(p.startswith(".") for p in Path(relative).parts) or
                physical.suffix not in STATIC_TYPES):
            raise Problem(404, "Страница не найдена.")
        self.respond(200, physical.read_bytes(), mime=STATIC_TYPES[physical.suffix])

    def route(self):
        user = None
        try:
            self.host_check()
            if not self.path.startswith("/") or self.path.startswith("//") or len(self.path) > 2048:
                raise Problem(400, "Некорректный адрес.")
            url = urlsplit(self.path)
            path = unquote(url.path)
            if "\\" in path or any(ord(c) < 32 for c in path) or ".." in path.split("/"):
                raise Problem(400, "Некорректный адрес.")
            with closing(db_open(self.server.db_path)) as db:
                user = self.get_user(db)
                if self.command == "POST":
                    self.write(db, path, user)
                else:
                    self.read(db, path, url.query, user)
        except Problem as exc:
            destination, caption = (("/admin", "Вернуться в редактор") if user and user["role"] == "admin" else
                                    ("/windows", "К окнам наблюдения"))
            self.respond(exc.status, layout(STATUS_TITLE.get(exc.status, "Не удалось выполнить действие"),
                         f'<p class="pl-error" role="alert">{esc(exc.detail)}</p>'
                         f'<a class="pl-primary ghost" href="{destination}">{caption}</a>', user))
        except (ValueError, UnicodeError):
            self.respond(400, layout("Неверный запрос", '<p class="pl-error">Проверьте форму и повторите действие.</p>', user))
        except sqlite3.Error:
            self.respond(503, layout("Хранилище недоступно", "<p>Повторите запрос через несколько секунд.</p>"))
        except (BrokenPipeError, ConnectionResetError):
            pass

    do_GET = route
    do_HEAD = route
    do_POST = route


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--db", type=Path, default=ROOT / "var" / "polyus.sqlite3")
    cli.add_argument("--port", type=int, default=PORT)
    args = cli.parse_args()
    try:
        # Bind before creating files or issuing credentials.
        with LocalServer(args.db.resolve(), args.port) as http:
            issued = initialize(args.db.resolve())
            if issued:
                print("Одноразовый показ учебных паролей для новой базы:", flush=True)
                for name, password in issued.items():
                    print(f"  {name:10} {password}", flush=True)
            print(f"Полюс: http://127.0.0.1:{http.server_port}/ · Ctrl+C для остановки", flush=True)
            http.serve_forever()
    except KeyboardInterrupt:
        print("\nСервер остановлен.", flush=True)


if __name__ == "__main__":
    main()
