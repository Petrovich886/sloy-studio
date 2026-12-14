"""Loopback-only local demo, no public deployment configuration."""
import argparse
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import sqlite3
from hmac import compare_digest
from urllib.parse import urlsplit

from store import Problem, ROOT, Store, TTL

COOKIE = "oborot_session"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "dist"), **kwargs)

    def log_message(self, *_args):
        # This local demo does not log cookies, form data, IPs, or query strings.
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'")
        super().end_headers()

    def json_response(self, status, payload, cookie=None):
        data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def host_guard(self, write=False):
        allowed = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        host = self.headers.get("Host", "")
        if host not in allowed:
            raise Problem(403, "Этот сервер доступен только на локальном компьютере.")
        if write:
            if self.headers.get("Sec-Fetch-Site", "same-origin") not in ("same-origin", "none"):
                raise Problem(403, "Запрос с другой страницы отклонён.")
            if "Origin" in self.headers and self.headers["Origin"] != "http://" + host:
                raise Problem(403, "Источник запроса не совпадает с сайтом.")

    def token(self):
        c = SimpleCookie()
        try:
            c.load(self.headers.get("Cookie", ""))
        except CookieError:
            return ""
        return c[COOKIE].value if COOKIE in c else ""

    def identity(self, role=None, write=False):
        user = self.server.store.session(self.token())
        if role and not user:
            raise Problem(401, "Сначала войдите в кабинет.")
        if role and role != user["role"]:
            raise Problem(403, "Эта операция недоступна вашей роли.")
        if write and (not user or not compare_digest(
                user["csrf"].encode(), self.headers.get("X-CSRF", "").encode())):
            raise Problem(403, "Сессия изменилась. Обновите страницу.")
        return user

    def read_json(self):
        if self.headers.get_content_type() != "application/json":
            raise Problem(415, "Ожидается JSON.")
        try:
            size = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Problem(400, "Нет размера запроса.")
        if not 0 < size <= 4096 or self.headers.get("Transfer-Encoding"):
            raise Problem(413, "Размер запроса недопустим.")
        try:
            obj = json.loads(self.rfile.read(size).decode("utf-8"))
        except (ValueError, UnicodeError):
            raise Problem(400, "Некорректные данные.")
        if not isinstance(obj, dict):
            raise Problem(400, "Ожидается объект JSON.")
        return obj

    def list_directory(self, _path):
        self.send_error(HTTPStatus.NOT_FOUND)
        return None

    def dispatch(self):
        try:
            self.host_guard(self.command == "POST")
            path = urlsplit(self.path).path
            if self.command in ("GET", "HEAD"):
                if not path.startswith("/api/"):
                    candidate = Path(self.translate_path(self.path)).resolve()
                    if not candidate.is_relative_to((ROOT / "dist").resolve()):
                        raise Problem(404, "Файл не найден.")
                    if self.command == "HEAD":
                        return super().do_HEAD()
                    return super().do_GET()
                return self.get_api(path)
            return self.post_api(path)
        except Problem as e:
            return self.json_response(e.status, {"error": str(e)})
        except sqlite3.OperationalError:
            return self.json_response(503, {"error": "Лавка занята. Повторите действие."})

    do_HEAD = dispatch
    do_GET = dispatch
    do_POST = dispatch

    def get_api(self, path):
        st = self.server.store
        if path == "/api/session":
            user = self.identity()
            return self.json_response(200, {"user": {k: user[k] for k in ("handle", "role", "csrf")} if user else None})
        if path == "/api/catalog":
            return self.json_response(200, st.catalog())
        if path == "/api/reservations":
            user = self.identity("customer")
            return self.json_response(200, st.reservations(user["id"]))
        if m := re.fullmatch(r"/api/reservations/(\d{1,10})", path, flags=re.ASCII):
            user = self.identity("customer")
            with st.connect() as c:
                return self.json_response(200, st._get(c, int(m[1]), user["id"]))
        if path == "/api/admin":
            self.identity("admin")
            return self.json_response(200, st.admin())
        raise Problem(404, "Адрес не найден.")

    def post_api(self, path):
        b = self.read_json()
        st = self.server.store
        if path == "/api/login":
            token = st.login(b.get("handle"), b.get("password"))
            old = self.token()
            if old:
                st.logout(old)
            ck = f"{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={TTL}"
            return self.json_response(200, {"ok": True}, ck)
        if path == "/api/logout":
            self.identity(write=True)
            st.logout(self.token())
            return self.json_response(200, {"ok": True},
                                      COOKIE + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0")
        if path == "/api/reservations":
            user = self.identity("customer", write=True)
            return self.json_response(201, st.reserve(user["id"], b.get("recordId")))
        if m := re.fullmatch(r"/api/reservations/(\d{1,10})/cancel", path, flags=re.ASCII):
            user = self.identity("customer", write=True)
            return self.json_response(200, st.transition(user["id"], int(m[1]), "cancelled"))
        if m := re.fullmatch(r"/api/admin/reservations/(\d{1,10})", path, flags=re.ASCII):
            user = self.identity("admin", write=True)
            return self.json_response(200, st.transition(user["id"], int(m[1]), b.get("status"), admin=True))
        if m := re.fullmatch(r"/api/admin/stock/(\d{1,10})", path, flags=re.ASCII):
            user = self.identity("admin", write=True)
            return self.json_response(200, st.set_stock(user["id"], int(m[1]), b.get("stock")))
        raise Problem(404, "Адрес не найден.")


def server_for(store, port=0):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.store = store
    return server


def main():
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument("--demo", action="store_true", help="Create the first random local demo accounts.")
    cmd.add_argument("--port", type=int, default=8080)
    cmd.add_argument("--db", type=Path, default=ROOT / "data" / "oborot.sqlite3")
    args = cmd.parse_args()
    st = Store(args.db)
    if args.demo:
        secrets_once = st.seed_demo()
        if secrets_once:
            print("Локальные пароли для вымышленных аккаунтов (показываются один раз):", flush=True)
            for name, secret in secrets_once.items():
                print(f"  {name}: {secret}", flush=True)
        else:
            print("Демо-аккаунты для этой базы уже созданы. Для чистой среды укажите новый --db.", flush=True)
    with server_for(st, args.port) as server:
        print(f"Оборот · http://127.0.0.1:{server.server_port}/\nТолько локальный показ. Нет торговли.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nОборот остановлен.")


if __name__ == "__main__":
    main()
