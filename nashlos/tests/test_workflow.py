"""Defensive tests against a freshly seeded local instance, no public contacts."""
from concurrent.futures import ThreadPoolExecutor
from http.cookiejar import CookieJar
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import threading
import unittest
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, HTTPCookieProcessor, Request

from app import LocalApp, database, initialize

class Stay(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

class Browser:
    def __init__(self, base):
        self.base = base
        self.cookies = CookieJar()
        self.opener = build_opener(HTTPCookieProcessor(self.cookies), Stay())

    def hit(self, path, form=None, headers=None, method=None):
        data = None if form is None else urlencode(form).encode()
        req = Request(self.base + path, data=data, headers=headers or {}, method=method)
        try:
            response = self.opener.open(req, timeout=5)
        except HTTPError as exc:
            response = exc
        with response:
            return response.code, response.headers, response.read().decode("utf-8")

    def post(self, path, **fields):
        token = next(c.value for c in self.cookies if c.name == "nashlos_csrf")
        return self.hit(path, {"csrf": token, **fields})

class Workflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = TemporaryDirectory()
        cls.db = Path(cls.temp.name) / "tests.sqlite3"
        cls.fixture = {"visitor-a": "fixture-alpha", "visitor-b": "fixture-bravo", "staff": "fixture-staff"}
        initialize(cls.db, cls.fixture)
        cls.server = LocalApp(0, cls.db)
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)
        cls.temp.cleanup()

    def login(self, name):
        b = Browser(self.base)
        self.assertEqual(b.hit("/login")[0], 200)
        status, headers, _ = b.post("/login", username=name, password=self.fixture[name])
        self.assertEqual(status, 303)
        cookies = headers.get_all("Set-Cookie", [])
        self.assertTrue(any("HttpOnly; SameSite=Strict" in c for c in cookies))
        self.assertEqual(headers["Location"], "/admin" if name == "staff" else "/cabinet")
        return b

    def submit(self, b, item, proof):
        status, headers, _ = b.post("/claim/new", item=str(item), detail=proof)
        self.assertEqual(status, 303)
        self.assertRegex(headers["Location"], r"^/claim/\d+$")
        return headers["Location"]

    def test_native_form_keeps_its_own_origin(self):
        b = Browser(self.base)
        status, headers, text = b.hit("/login")
        self.assertEqual((status, headers["Referrer-Policy"]), (200, "same-origin"))
        self.assertIn('action="/login" method="post"', text)
        csrf = next(c.value for c in b.cookies if c.name == "nashlos_csrf")
        data = {"username":"visitor-a", "password":self.fixture["visitor-a"], "csrf":csrf}
        self.assertEqual(b.hit("/login", data, {"Origin":self.base})[0], 303)

    def test_cross_site_and_opaque_form_origins_rejected(self):
        b = Browser(self.base)
        b.hit("/login")
        csrf = next(c.value for c in b.cookies if c.name == "nashlos_csrf")
        data = {"username":"visitor-a", "password":self.fixture["visitor-a"], "csrf":csrf}
        for headers in ({"Origin":"null"}, {"Origin":"https://example.invalid"},
                        {"Origin":self.base, "Sec-Fetch-Site":"cross-site"}):
            self.assertEqual(b.hit("/login", data, headers)[0], 403)

    def test_assets_navigation_and_item_redirect(self):
        anon = Browser(self.base)
        code, hdr, doc = anon.hit("/")
        self.assertEqual(code, 200)
        self.assertIn('href="/cabinet"', doc)
        self.assertIn('href="/admin"', doc)
        self.assertIn('frame-ancestors', hdr["Content-Security-Policy"])
        self.assertIn("/claim/new?item=", anon.hit("/bureau.js")[2])
        self.assertEqual(anon.hit("/art/city.webp", method="HEAD")[0], 200)
        self.assertEqual(anon.hit("/app.py")[0], 404)
        code, hdr, _ = anon.hit("/claim/new?item=0")
        self.assertEqual((code, hdr["Location"]), (303, "/login?item=0"))
        anon.hit(hdr["Location"])
        code, hdr, _ = anon.post("/login", username="visitor-a", password=self.fixture["visitor-a"], item="0")
        self.assertEqual((code, hdr["Location"]), (303, "/claim/new?item=0"))
        self.assertIn("Р-128", anon.hit(hdr["Location"])[2])
        self.assertEqual(anon.hit("/claim/new?item=99")[0], 400)

    def test_login_logout_and_role_separation(self):
        b = Browser(self.base)
        self.assertEqual(b.hit("/cabinet")[0], 303)
        self.assertEqual(b.hit("/admin")[1]["Location"], "/login?role=staff")
        self.assertEqual(b.post("/login", username="visitor-a", password="wrong")[0], 401)
        user, staff = self.login("visitor-a"), self.login("staff")
        self.assertEqual(user.hit("/admin")[0], 403)
        self.assertEqual(staff.hit("/cabinet")[0], 403)
        self.assertEqual(staff.post("/claim/new", item="8", detail="Тёмные полоски сбоку")[0], 403)
        self.assertEqual(user.post("/logout")[0], 303)
        self.assertEqual(user.hit("/cabinet")[0], 303)

    def test_privacy_clarification_and_terminal_status(self):
        a, b, staff = self.login("visitor-a"), self.login("visitor-b"), self.login("staff")
        detail = "Книжный знак: <макет>"
        path = self.submit(a, 3, detail)
        self.assertEqual(a.post("/claim/new", item="3", detail="Похожий знак с листом")[0], 409)
        self.assertEqual(b.hit(path)[0], 404)
        self.assertNotIn(detail, b.hit("/cabinet")[2])
        self.assertEqual(b.hit("/admin"+path)[0], 403)
        self.assertEqual(b.post(path+"/reply", response="Знак всё ещё на месте")[0], 404)
        self.assertEqual(Browser(self.base).hit(path)[0], 401)
        page = a.hit(path)[2]
        self.assertIn("&lt;макет&gt;", page)
        self.assertNotIn("<макет>", page)
        self.assertNotIn("Книжный знак", a.hit("/")[2])
        self.assertIn("&lt;макет&gt;", staff.hit("/admin"+path)[2])
        self.assertEqual(staff.post("/admin"+path, action="ask", question="inner")[0], 303)
        self.assertIn("Нужна примета", a.hit(path)[2])
        self.assertEqual(staff.post("/admin"+path, action="approve")[0], 409)
        self.assertEqual(a.post(path+"/reply", response="На внутренней стороне кармана")[0], 303)
        self.assertEqual(staff.post("/admin"+path, action="approve")[0], 303)
        html = a.hit(path)[2]
        self.assertIn("Одобрена", html)
        self.assertIn("Добавлена ещё одна примета", html)
        self.assertEqual(staff.post("/admin"+path, action="reject")[0], 409)

    def test_form_guards_and_no_contact_details(self):
        a = self.login("visitor-a")
        self.assertEqual(a.hit("/claim/new", {"item":"4","detail":"Красная дуга у края"})[0], 403)
        token = next(c.value for c in a.cookies if c.name == "nashlos_csrf")
        self.assertEqual(a.hit("/claim/new", {"csrf":token,"item":"4","detail":"Красная дуга у края"},
                               {"Origin":"https://example.invalid"})[0], 403)
        self.assertEqual(a.post("/claim/new", item="4", detail="Сошлитесь на +7 000 000 0000")[0], 400)
        self.assertEqual(a.post("/claim/new", item="4", detail="user@example.test")[0], 400)
        self.assertEqual(a.post("/claim/new", item="4", detail="а"*151)[0], 400)
        self.assertEqual(a.post("/claim/new", item="24", detail="Красная дуга у края")[0], 400)

    def test_only_one_approved_and_competitor_notified(self):
        a, b = self.login("visitor-a"), self.login("visitor-b")
        p1, p2 = self.submit(a, 10, "Вышитая дуга на кромке"), self.submit(b, 10, "Серый шов на обороте")
        admin1, admin2 = self.login("staff"), self.login("staff")
        barrier = threading.Barrier(2)
        def approve(actor, path):
            barrier.wait(timeout=5)
            return actor.post("/admin"+path, action="approve")[0]
        with ThreadPoolExecutor(2) as ex:
            one, two = ex.submit(approve, admin1, p1), ex.submit(approve, admin2, p2)
            self.assertEqual(sorted((one.result(), two.result())), [303, 409])
        with database(self.db) as con:
            state = [row["status"] for row in con.execute("SELECT status FROM claims WHERE item=10")]
            self.assertCountEqual(state, ["approved", "rejected"])
        a_html,b_html = a.hit(p1)[2], b.hit(p2)[2]
        self.assertEqual(sum("По вещи принято другое решение" in h for h in (a_html,b_html)), 1)
        self.assertNotIn("Серый шов на обороте", a_html)
        self.assertNotIn("Вышитая дуга на кромке", b_html)

if __name__ == "__main__":
    unittest.main(verbosity=2)
