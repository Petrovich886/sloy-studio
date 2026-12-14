"""Local-only reference app. Use python app.py (Python 3.10+)."""
from contextlib import contextmanager
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from http.cookies import SimpleCookie, CookieError
from urllib.parse import urlsplit
import argparse
import hashlib
import hmac
import json
import mimetypes
import secrets
import sqlite3
import time

HERE = Path(__file__).resolve().parent
PUBLIC = HERE / "public"
DEFAULT_DB = HERE / "var" / "press.sqlite3"
SESSION_LIFETIME = 21600
DEMO_ACCOUNTS = (
    ("artist", "demo-artist", "artist"),
    ("guest", "demo-guest", "artist"),
    ("curator", "demo-curator", "curator"),
)


def token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def derive(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 300_000)


@contextmanager
def connection(path):
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def init(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with connection(path) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript("""
          CREATE TABLE IF NOT EXISTS users (
            name TEXT PRIMARY KEY, salt BLOB NOT NULL, password BLOB NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('artist', 'curator'))
          );
          CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY, csrf TEXT NOT NULL,
            owner TEXT NOT NULL REFERENCES users(name), expires INTEGER NOT NULL
          );
          CREATE TABLE IF NOT EXISTS designs (
            id INTEGER PRIMARY KEY,
            owner TEXT NOT NULL REFERENCES users(name),
            title TEXT NOT NULL, preset INTEGER NOT NULL CHECK(preset BETWEEN 0 AND 2),
            ink INTEGER NOT NULL CHECK(ink BETWEEN 0 AND 4),
            swap INTEGER NOT NULL CHECK(swap IN (0, 1)),
            x INTEGER NOT NULL CHECK(x BETWEEN -24 AND 24),
            y INTEGER NOT NULL CHECK(y BETWEEN -24 AND 24),
            status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','approved','rejected')),
            note TEXT NOT NULL DEFAULT '',
            moderator TEXT REFERENCES users(name), moderated_at INTEGER
          );
        """)
        db.execute("DELETE FROM sessions WHERE expires <= ?", (int(time.time()),))
        for name, password, role in DEMO_ACCOUNTS:
            if db.execute("SELECT 1 FROM users WHERE name=?", (name,)).fetchone() is None:
                salt = secrets.token_bytes(24)
                db.execute("INSERT OR IGNORE INTO users VALUES(?,?,?,?)",
                           (name, salt, derive(password, salt), role))


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def design_input(body):
    def number(k, lo, hi):
        value = body.get(k)
        if type(value) is not int or not lo <= value <= hi:
            raise Problem(400, f"Неверное значение «{k}».")
        return value
    title = body.get("title")
    sw = body.get("swap")
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 60 or not title.isprintable():
        raise Problem(400, "Название должно содержать от 1 до 60 печатных символов.")
    if type(sw) is not bool:
        raise Problem(400, "Неверный порядок слоёв.")
    return title.strip(), number("preset", 0, 2), number("ink", 0, 4), int(sw), number("x", -24, 24), number("y", -24, 24)


def view(row):
    d = dict(row)
    d["swap"] = bool(d["swap"])
    return d


class App(BaseHTTPRequestHandler):
    server_version = "Ottisk-local"
    protocol_version = "HTTP/1.0"

    def reply(self, status, data, typ="application/json; charset=utf-8", headers=()):
        if typ.startswith("application/json"):
            data = json.dumps(data, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        for k, v in headers:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        if self.headers.get_content_type() != "application/json":
            raise Problem(415, "Ожидается JSON.")
        try:
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 < size <= 8192:
                raise Problem(413, "Допустимо не более 8192 байт.")
            x = json.loads(self.rfile.read(size))
        except (ValueError, UnicodeError):
            raise Problem(400, "Некорректный JSON.") from None
        if not isinstance(x, dict):
            raise Problem(400, "Ожидается JSON-объект.")
        return x

    def session(self, db):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except CookieError:
            return None
        morsel = cookie.get("ottisk_session")
        if not morsel or len(morsel.value) != 43:
            return None
        return db.execute("""
          SELECT u.name,u.role,s.csrf,s.token FROM sessions s JOIN users u ON s.owner=u.name
          WHERE s.token=? AND s.expires>?
        """, (token_hash(morsel.value), int(time.time()))).fetchone()

    def auth(self, db, role=None, write=False):
        sess = self.session(db)
        if sess is None:
            raise Problem(401, "Войдите в кабинет.")
        if role is not None and sess["role"] != role:
            raise Problem(403, "Нет доступа для этой роли.")
        if write and not hmac.compare_digest(sess["csrf"].encode(), self.headers.get("X-CSRF-Token", "").encode()):
            raise Problem(403, "Проверка сеанса не пройдена.")
        return sess

    def static(self, path):
        name = "index.html" if path == "/" else path[1:]
        if not name or "/" in name or "\\" in name or name.startswith("."):
            raise Problem(404, "Страница не найдена.")
        file = PUBLIC / name
        if not file.is_file():
            raise Problem(404, "Страница не найдена.")
        typ = mimetypes.guess_type(name)[0] or "application/octet-stream"
        if typ.startswith("text/") or typ in ("application/javascript", "application/json"):
            typ += "; charset=utf-8"
        self.reply(200, file.read_bytes(), typ)

    def api(self, path, db):
        method = self.command
        if method == "GET" and path == "/api/session":
            sess = self.session(db)
            return 200, (dict(name=sess["name"], role=sess["role"], csrf=sess["csrf"]) if sess else None), ()
        if method == "POST" and path == "/api/login":
            body = self.body()
            name, password = body.get("name"), body.get("password")
            if not isinstance(name, str) or not isinstance(password, str) or len(name) > 64 or len(password) > 128:
                raise Problem(400, "Проверьте имя и пароль.")
            row = db.execute("SELECT * FROM users WHERE name=?", (name.strip(),)).fetchone()
            salted = derive(password, row["salt"] if row else bytes(24))
            if not row or not hmac.compare_digest(salted, row["password"]):
                raise Problem(401, "Неверное имя пользователя или пароль.")
            old = self.session(db)
            token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
            now = int(time.time())
            if old:
                db.execute("DELETE FROM sessions WHERE token=?", (old["token"],))
            db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
            db.execute("INSERT INTO sessions VALUES(?,?,?,?)",
                       (token_hash(token), csrf, row["name"], now+SESSION_LIFETIME))
            return 200, dict(name=row["name"], role=row["role"], csrf=csrf), (
                ("Set-Cookie", f"ottisk_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={SESSION_LIFETIME}"),)
        if method == "POST" and path == "/api/logout":
            sess = self.auth(db, write=True)
            self.body()
            db.execute("DELETE FROM sessions WHERE token=?", (sess["token"],))
            return 200, None, (("Set-Cookie", "ottisk_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"),)
        if method == "GET" and path == "/api/gallery":
            rows = db.execute("""
                SELECT id,title,preset,ink,swap,x,y FROM designs
                WHERE status='approved' ORDER BY moderated_at DESC,id DESC
            """)
            return 200, [view(row) for row in rows], ()
        if path == "/api/designs" and method in ("GET", "POST"):
            sess = self.auth(db, "artist", write=(method=="POST"))
            if method == "GET":
                rows = db.execute("SELECT * FROM designs WHERE owner=? ORDER BY id DESC", (sess["name"],))
                return 200, [view(row) for row in rows], ()
            vals = design_input(self.body())
            new = db.execute("INSERT INTO designs(owner,title,preset,ink,swap,x,y) VALUES(?,?,?,?,?,?,?)",
                             (sess["name"], *vals)).lastrowid
            return 201, view(db.execute("SELECT * FROM designs WHERE id=?", (new,)).fetchone()), ()
        if method == "GET" and path == "/api/review":
            self.auth(db, "curator")
            rows = db.execute("SELECT * FROM designs WHERE status!='draft' ORDER BY status='pending' DESC,id DESC")
            return 200, [view(row) for row in rows], ()
        parts = path.split("/")
        if len(parts) == 5 and parts[:3] == ["", "api", "designs"] and parts[3].isascii() and parts[3].isdigit() and len(parts[3]) <= 18:
            id = int(parts[3])
            if method == "GET" and parts[4] == "open":
                sess = self.auth(db, "artist")
                r = db.execute("SELECT * FROM designs WHERE id=? AND owner=?", (id, sess["name"])).fetchone()
                if not r:
                    raise Problem(404, "Макет не найден.")
                return 200, view(r), ()
            if method == "POST" and parts[4] == "submit":
                sess = self.auth(db, "artist", write=True)
                self.body()
                row = db.execute("SELECT status FROM designs WHERE id=? AND owner=?", (id, sess["name"])).fetchone()
                if not row:
                    raise Problem(404, "Макет не найден.")
                changed = db.execute("""
                  UPDATE designs SET status='pending' WHERE id=? AND owner=? AND status='draft'
                """, (id, sess["name"])).rowcount
                if not changed:
                    raise Problem(409, "Можно отправить только черновик.")
                return 200, view(db.execute("SELECT * FROM designs WHERE id=?", (id,)).fetchone()), ()
            if method == "POST" and parts[4] == "review":
                sess = self.auth(db, "curator", write=True)
                body = self.body()
                new, note = body.get("status"), body.get("note")
                if new not in ("approved", "rejected") or not isinstance(note, str) or not 1 <= len(note.strip()) <= 280 or not note.isprintable():
                    raise Problem(400, "Выберите решение и оставьте заметку от 1 до 280 символов.")
                changed = db.execute("""
                  UPDATE designs SET status=?, note=?, moderator=?, moderated_at=?
                  WHERE id=? AND status='pending'
                """, (new, note.strip(), sess["name"], int(time.time()), id)).rowcount
                if not changed:
                    raise Problem(409, "Макет уже рассмотрен или не отправлен.")
                return 200, view(db.execute("SELECT * FROM designs WHERE id=?", (id,)).fetchone()), ()
        raise Problem(404, "Такого действия нет.")

    def handle_request(self):
        try:
            host = self.headers.get("Host")
            if host not in self.server.allowed_hosts:
                raise Problem(400, "Приложение доступно только локально.")
            url = urlsplit(self.path)
            if url.scheme or url.netloc:
                raise Problem(400, "Некорректный адрес.")
            if self.command == "POST":
                origin = self.headers.get("Origin")
                if origin and origin != f"http://{host}":
                    raise Problem(403, "Недопустимый источник запроса.")
                if not url.path.startswith("/api/"):
                    raise Problem(404, "Такого действия нет.")
            if not url.path.startswith("/api/"):
                return self.static(url.path)
            with connection(self.server.db_path) as db:
                status, body, headers = self.api(url.path, db)
            self.reply(status, body, headers=headers)
        except Problem as e:
            self.reply(e.status, {"error": str(e)})
        except sqlite3.Error as e:
            self.log_error("Database error: %s", e)
            self.reply(500, {"error": "Хранилище недоступно."})
        except ValueError:
            self.reply(400, {"error": "Некорректный адрес."})

    do_GET = do_POST = handle_request


def make_server(db_path, port=8037):
    init(Path(db_path))
    srv = ThreadingHTTPServer(("127.0.0.1", port), App)
    srv.db_path = Path(db_path)
    srv.allowed_hosts = {f"127.0.0.1:{srv.server_port}", f"localhost:{srv.server_port}"}
    return srv


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--port", type=int, default=8037)
    p.add_argument("--db", type=Path, default=DEFAULT_DB)
    args = p.parse_args()
    with make_server(args.db, args.port) as server:
        print(f"Оттиск · http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
