"""Local HTTP integration tests. Starts the same server used by app.py."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection
from http.cookies import SimpleCookie
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from urllib.parse import urlencode

from app import LocalServer, db_open, initialize


DEMO = {"observer": "FixtureObserverOne!", "observer2": "FixtureObserverTwo!", "editor": "FixtureEditor!"}
CSRF = re.compile(r'name="csrf" value="([A-Za-z0-9_-]{43})"')


class Browser:
    def __init__(self, port):
        self.port, self.cookies = port, {}

    def request(self, method, path, data=None, headers=None):
        extra = dict(headers or {})
        if self.cookies:
            extra["Cookie"] = "; ".join(f"{k}={v}" for k,v in self.cookies.items())
        if data is not None:
            extra["Content-Type"] = "application/x-www-form-urlencoded"
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=6)) as conn:
            conn.request(method, path, None if data is None else urlencode(data), headers=extra)
            resp = conn.getresponse()
            status, text, response_headers = resp.status, resp.read().decode("utf-8", "replace"), resp.getheaders()
            for header, val in response_headers:
                if header == "Set-Cookie":
                    morsels = SimpleCookie(val)
                    for name, morsel in morsels.items():
                        if morsel["max-age"] == "0":
                            self.cookies.pop(name,None)
                        else:
                            self.cookies[name] = morsel.value
            return status, text, dict(response_headers)

    def get(self, path):
        return self.request("GET", path)

    def post(self, path, data, headers=None):
        return self.request("POST", path, data, headers)


class Routes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = TemporaryDirectory()
        cls.file = Path(cls.directory.name) / "test.sqlite3"
        initialize(cls.file, DEMO)
        cls.server = LocalServer(cls.file, 0)
        cls.port = cls.server.server_port
        cls.thread = Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.thread.join(timeout=5)
        cls.server.server_close()
        cls.directory.cleanup()

    def setUp(self):
        with closing(db_open(self.file)) as db, db:
            db.execute("DELETE FROM sessions")
            db.execute("DELETE FROM plans")
            db.execute("DELETE FROM windows WHERE id>4")
            db.execute("UPDATE windows SET status='published',note='Тест',revision=1 WHERE id=1")

    def browser(self):
        return Browser(self.port)

    def signed(self, name="observer"):
        browser = self.browser()
        status, text, rr = browser.get("/login")
        self.assertEqual(status, 200)
        self.assertIn("SameSite=Strict", rr["Set-Cookie"])
        result, _, head = browser.post("/login", {"username":name, "password":DEMO[name], "csrf":CSRF.search(text)[1]})
        self.assertEqual(result, 303)
        self.assertEqual(head["Location"], "/admin" if name == "editor" else "/account")
        self.assertIn("polyus_sid", browser.cookies)
        return browser

    def csrf(self, b, path="/account"):
        status, text, _ = b.get(path)
        self.assertEqual(status, 200)
        return CSRF.search(text)[1]

    def fixture(self, **overrides):
        return dict(place="teriberka", title="Полярная зарисовка", note="Свежая заметка редактора",
                    starts="2027-01-23T21:30", ends="2027-01-24T00:15") | overrides

    def test_native_form_keeps_its_own_origin(self):
        b = self.browser()
        status, text, h = b.get("/login")
        self.assertEqual((status, h["Referrer-Policy"]), (200, "same-origin"))
        self.assertIn('action="/login" method="post"', text)
        form = {"username":"observer", "password":DEMO["observer"], "csrf":CSRF.search(text)[1]}
        self.assertEqual(b.post("/login", form, {"Origin": f"http://127.0.0.1:{self.port}"})[0], 303)

    def test_cross_site_and_opaque_form_origins_rejected(self):
        b = self.browser()
        _, text, _ = b.get("/login")
        form = {"username":"observer", "password":DEMO["observer"], "csrf":CSRF.search(text)[1]}
        for headers in ({"Origin":"null"}, {"Origin":"https://example.invalid"},
                        {"Origin":f"http://127.0.0.1:{self.port}", "Sec-Fetch-Site":"cross-site"}):
            self.assertEqual(b.post("/login", form, headers)[0], 403)

    def test_original_home_archived_assets_and_navigation(self):
        b = self.browser()
        st, h, headers = b.get("/")
        self.assertEqual(st, 200)
        self.assertIn('href="/account"', h)
        self.assertIn('href="/admin"', h)
        self.assertIn('src="camera.js"', h)
        self.assertIn('архив NOAA', h)
        self.assertIn("connect-src 'self'", headers["Content-Security-Policy"])
        for path in ("/sky.js","/media/snapshot.json","/media/thumb/0.webp","/plans.css"):
            self.assertEqual(b.get(path)[0], 200)
        self.assertIn("const source=archive||await saved", b.get("/app.js")[1])

    def test_public_window_filter_excludes_draft_cancelled(self):
        b = self.browser()
        st, text, _ = b.get("/windows")
        self.assertEqual(st, 200)
        self.assertIn("Над фьордом",text)
        self.assertNotIn("Кадр над плато",text)
        self.assertNotIn("Вечер над заливом",text)
        self.assertNotIn("Над фьордом",b.get("/windows?place=teriberka")[1])
        self.assertEqual(b.get("/windows?place=missing")[0],422)
        self.assertEqual(b.get("/account")[2]["Location"], "/login")
        self.assertEqual(b.get("/admin")[2]["Location"], "/login?to=admin")

    def test_roles_and_form_security(self):
        u, a = self.signed(), self.signed("editor")
        self.assertEqual(u.get("/admin")[0],403)
        self.assertEqual(a.get("/account")[0],403)
        self.assertEqual(u.post("/admin/windows", self.fixture(csrf=self.csrf(u)))[0],403)
        self.assertEqual(a.post("/plans", {"window":"1","csrf":self.csrf(a,"/admin")})[0],403)
        self.assertEqual(u.post("/plans", {"window":"1","csrf":"invalid"})[0],403)
        self.assertEqual(u.post("/plans", {"window":"1","csrf":self.csrf(u)}, {"Origin":"https://example.test"})[0],403)

    def test_saved_plan_survives_relogin_and_is_private(self):
        u, v = self.signed(), self.signed("observer2")
        one = {"window":"1","csrf":self.csrf(u)}
        self.assertEqual(u.post("/plans", one)[0],303)
        self.assertEqual(u.post("/plans", one)[0],303)
        st, mine, _ = self.signed().get("/account")
        self.assertEqual(st, 200)
        self.assertEqual(mine.count('data-window="1"'), 1)
        self.assertNotIn('data-window="1"', v.get("/account")[1])
        plan = re.search(r'action="(/plans/\d+/remove)"',mine)[1]
        self.assertEqual(v.post(plan, {"csrf":self.csrf(v)})[0],404)
        self.assertEqual(u.post(plan, {"csrf":self.csrf(u)})[0],303)
        self.assertNotIn('data-window="1"', u.get("/account")[1])

    def test_invalid_dates_and_draft_publish_cancellation(self):
        a, u = self.signed("editor"), self.signed()
        csrf=self.csrf(a,"/admin")
        for variant in (self.fixture(starts="2027-02-30T21:30",csrf=csrf),
                        self.fixture(ends="2027-01-23T21:31",csrf=csrf),
                        self.fixture(place="fake",csrf=csrf)):
            self.assertEqual(a.post("/admin/windows", variant)[0],422)
        form = self.fixture(csrf=csrf)
        self.assertEqual(a.post("/admin/windows", form | {"status":"published"})[0],303)
        with closing(db_open(self.file)) as db:
            row = db.execute("SELECT * FROM windows WHERE title=?", (form["title"],)).fetchone()
            self.assertEqual(row["status"],"draft")
            n = row["id"]
        self.assertEqual(u.post("/plans", {"window":str(n),"csrf":self.csrf(u)})[0],404)
        self.assertNotIn(form["title"], u.get("/windows")[1])
        self.assertEqual(a.post(f"/admin/windows/{n}", form | {"status":"published","revision":"1"})[0],303)
        self.assertIn(form["title"], u.get("/windows")[1])
        self.assertEqual(u.post("/plans", {"window":str(n),"csrf":self.csrf(u)})[0],303)
        self.assertEqual(a.post(f"/admin/windows/{n}", form | {"status":"published","revision":"1"})[0],409)
        self.assertEqual(a.post(f"/admin/windows/{n}", form | {"status":"draft","revision":"2"})[0],422)
        self.assertEqual(a.post(f"/admin/windows/{n}", form | {"note":"Отменено учебное окно", "status":"cancelled","revision":"2"})[0],303)
        self.assertIn("Отменено учебное окно",u.get("/account")[1])
        self.assertNotIn(form["title"],u.get("/windows")[1])
        self.assertEqual(u.post("/plans", {"window":str(n),"csrf":self.csrf(u)})[0],404)
        self.assertEqual(a.post(f"/admin/windows/{n}", form | {"status":"published","revision":"3"})[0],422)

    def test_admin_notes_are_escaped(self):
        a = self.signed("editor")
        self.assertEqual(a.post("/admin/windows",self.fixture(title="<script>x</script>",note="<img src=x>",
                                                            csrf=self.csrf(a,"/admin")))[0],303)
        html = a.get("/admin")[1]
        self.assertNotIn("<script>x</script>",html)
        self.assertIn("&lt;script&gt;x&lt;/script&gt;",html)

    def test_logout_and_session_expiry(self):
        u = self.signed()
        self.assertEqual(u.post("/logout", {"csrf":self.csrf(u)})[0],303)
        self.assertNotIn("polyus_sid",u.cookies)
        self.assertEqual(u.get("/account")[0],303)
        v = self.signed()
        with closing(db_open(self.file)) as db, db:
            db.execute("UPDATE sessions SET expiry=0")
        self.assertEqual(v.get("/account")[0],303)

    def test_wrong_password_rejected_and_cookie_not_issued(self):
        b = self.browser()
        login = b.get("/login")[1]
        failed = b.post("/login", {"username":"editor","password":"wrong","csrf":CSRF.search(login)[1]})
        self.assertEqual(failed[0],401)
        self.assertNotIn("polyus_sid", b.cookies)

    def test_static_root_cannot_reach_database_and_bad_host_rejected(self):
        b = self.browser()
        self.assertEqual(b.get("/%2e%2e/schema.sql")[0],400)
        self.assertEqual(b.get("/var/test.sqlite3")[0],404)
        self.assertEqual(b.request("GET", "/", headers={"Host":"example.test"})[0],400)

    def test_parallel_save_is_idempotent(self):
        u = self.signed()
        fields = {"window":"1","csrf":self.csrf(u)}
        def click(_):
            b = self.browser()
            b.cookies = dict(u.cookies)
            return b.post("/plans", fields)[0]
        with ThreadPoolExecutor(max_workers=4) as executor:
            self.assertEqual(list(executor.map(click, range(4))), [303] * 4)
        self.assertEqual(u.get("/account")[1].count('data-window="1"'),1)


if __name__ == "__main__":
    unittest.main()
