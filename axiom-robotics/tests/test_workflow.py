import http.cookiejar
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Browser:
    def __init__(self, origin):
        self.origin = origin
        self.jar = http.cookiejar.CookieJar()
        self.opener = build_opener(NoRedirect(), HTTPCookieProcessor(self.jar))

    def request(self, path, data=None, origin=None, host=None):
        headers = {}
        body = None
        if data is not None:
            body = urlencode(data).encode("utf-8")
            if origin is not False:
                headers["Origin"] = self.origin if origin is None else origin
            headers["Content-Type"] = "application/x-www-form-urlencoded"
        if host is not None:
            headers["Host"] = host
        req = Request(self.origin + path, headers=headers, data=body)
        try:
            result = self.opener.open(req, timeout=5)
        except HTTPError as error:
            result = error
        with result:
            return result.status, result.headers, result.read().decode("utf-8")

    def login(self, login, password):
        return self.request("/login", {"login": login, "password": password})


class Workflow(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.dbpath = Path(self.temp.name) / "test.sqlite3"
        self.start()

    def start(self, demo=True):
        cmd = [sys.executable, "-B", str(ROOT / "app.py"), "--port", "0", "--db", str(self.dbpath)]
        if demo:
            cmd += ["--demo"]
        self.process = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE,
                                        stderr=subprocess.PIPE, text=True)
        self.addCleanup(self.stop, self.process)
        out = self.process.stdout.readline().strip()
        self.assertRegex(out, r"http://127\.0\.0\.1:\d+/")
        self.origin = re.search(r"http://127\.0\.0\.1:\d+", out).group()
        self.client, self.other, self.engineer = [Browser(self.origin) for _ in range(3)]

    @staticmethod
    def stop(process):
        if process.poll() is None:
            process.terminate()
            process.wait(5)
        process.stdout.close()
        process.stderr.close()

    def login_all(self):
        for agent, user, password, expected in (
            (self.client, "engineer", "Axiom-client-demo-83", "/cabinet"),
            (self.other, "planner", "Axiom-planner-demo-83", "/cabinet"),
            (self.engineer, "manager", "Axiom-manager-demo-83", "/admin"),
        ):
            status, heads, _ = agent.login(user, password)
            self.assertEqual(status, 303)
            self.assertEqual(heads["Location"], expected)
            self.assertIn("HttpOnly", heads["Set-Cookie"])
            self.assertIn("SameSite=Strict", heads["Set-Cookie"])

    def create(self, task="Укладка коробок на поддон, 15 кг"):
        status, headers, _ = self.client.request(
            "/cabinet/quotes", {"model": "AP-120", "units": 2, "task": task}
        )
        self.assertEqual(status, 303)
        return headers["Location"]

    def test_catalog_cabinet_and_assets(self):
        code, headers, data = self.client.request("/")
        self.assertEqual(code, 200)
        self.assertIn("Промышленные роботы", data)
        self.assertIn('href="/cabinet"', data)
        self.assertIn('href="/admin"', data)
        self.assertIn("script-src 'self'", headers["Content-Security-Policy"])
        self.assertEqual(self.client.request("/main.js?v=9")[0], 200)
        self.assertEqual(self.client.request("/ax12/exhibit.js")[0], 200)
        self.assertEqual(self.client.request("/workbench.css")[0], 200)
        self.assertEqual(self.client.request("/cabinet")[1]["Location"], "/login")
        self.assertEqual(self.client.request("/admin")[1]["Location"], "/login?view=admin")

    def test_catalog_model_survives_login(self):
        self.assertEqual(self.client.request("/cabinet?model=AX-65")[1]["Location"], "/login?model=AX-65")
        self.assertIn('name="model" value="AX-65"', self.client.request("/login?model=AX-65")[2])
        status, headers, _ = self.client.request(
            "/login", {"login": "engineer", "password": "Axiom-client-demo-83", "model": "AX-65"}
        )
        self.assertEqual(status, 303)
        self.assertEqual(headers["Location"], "/cabinet?model=AX-65")
        self.assertIn('value="AX-65" selected', self.client.request(headers["Location"])[2])

    def test_client_engineer_workflow_and_audit(self):
        self.login_all()
        quote = self.create("Робот для тестовой укладки <контейнера>")
        admin_path = quote.replace("/cabinet/", "/admin/", 1)
        body = self.client.request(quote)[2]
        self.assertIn("Получена", body)
        self.assertIn("&lt;контейнера&gt;", body)
        self.assertIn("AP-120", body)
        self.assertIn(admin_path, self.engineer.request("/admin")[2])
        self.assertEqual(self.engineer.request(admin_path, {"status": "ready", "estimate": 985000})[0], 409)
        self.assertEqual(self.engineer.request(admin_path, {"status": "review"})[0], 303)
        self.assertIn("На рассмотрении", self.client.request(quote)[2])
        self.assertEqual(self.engineer.request(admin_path, {"status": "ready", "estimate": 0})[0], 422)
        self.assertEqual(self.engineer.request(admin_path, {"status": "ready", "estimate": 985000})[0], 303)
        body = self.client.request(quote)[2]
        self.assertIn("985 000 ₽", body)
        self.assertIn("Смета готова", body)
        self.assertEqual(self.engineer.request(admin_path, {"status": "review"})[0], 409)
        with sqlite3.connect(self.dbpath) as db:
            self.assertEqual(db.execute("select estimate from quotes").fetchone(), (985000,))
            self.assertEqual(db.execute("select before,after,estimate from quote_events order by id").fetchall(),
                             [(None,"received",None),("received","review",None),("review","ready",985000)])

    def test_role_and_record_ownership_checks(self):
        self.login_all()
        q = self.create()
        self.assertEqual(self.other.request(q)[0], 404)
        self.assertNotIn(q, self.other.request("/cabinet")[2])
        self.assertEqual(self.client.request("/admin")[0], 403)
        self.assertEqual(self.client.request(q.replace("/cabinet/", "/admin/"), {"status": "review"})[0], 403)
        self.assertEqual(self.engineer.request("/cabinet/quotes", {"model": "AX-12", "units": 1, "task": "Фиктивная задача"})[0], 403)
        self.assertEqual(Browser(self.origin).request("/cabinet/quotes", {"model": "AX-12"})[0], 401)

    def test_native_form_keeps_its_own_origin(self):
        code, headers, body = self.client.request("/login")
        self.assertEqual(code, 200)
        self.assertEqual(headers["Referrer-Policy"], "same-origin")
        self.assertIn('method="post" action="/login"', body)
        self.assertEqual(self.client.login("engineer", "Axiom-client-demo-83")[0], 303)

    def test_cross_site_and_opaque_form_origins_rejected(self):
        payload = {"login": "engineer", "password": "Axiom-client-demo-83"}
        for origin in ("null", "https://example.invalid"):
            self.assertEqual(self.client.request("/login", payload, origin=origin)[0], 403)
        request = Request(self.origin + "/login", data=urlencode(payload).encode(),
                          headers={"Origin": self.origin, "Sec-Fetch-Site": "cross-site"})
        with self.assertRaises(HTTPError) as rejected:
            self.client.opener.open(request, timeout=5)
        self.assertEqual(rejected.exception.code, 403)
        rejected.exception.close()

    def test_login_logout_validation_and_same_origin(self):
        self.assertEqual(self.client.login("engineer", "неверный-пароль")[0], 401)
        self.assertEqual(self.client.request("/login", {"login": "engineer", "password": "Axiom-client-demo-83"}, origin="http://elsewhere.invalid")[0], 403)
        self.assertEqual(self.client.request("/", host="elsewhere.invalid")[0], 400)
        self.login_all()
        self.assertEqual(self.client.request("/cabinet/quotes", {"model": "AX-12", "units": 1, "task": "Фиктивная задача"}, origin=False)[0], 403)
        for data in ({"model": "fake", "units": 1, "task": "Фиктивная задача"},
                     {"model": "AX-12", "units": 201, "task": "Фиктивная задача"},
                     {"model": "AX-12", "units": 1, "task": "Коротко"}):
            self.assertEqual(self.client.request("/cabinet/quotes", data)[0], 422)
        with sqlite3.connect(self.dbpath) as db:
            self.assertEqual(db.execute("select count(*) from quotes").fetchone(), (0,))
        self.assertEqual(self.client.request("/logout", {})[0], 303)
        self.assertEqual(self.client.request("/cabinet")[1]["Location"], "/login")

    def test_data_survives_process_restart(self):
        self.login_all()
        quote = self.create("Данные сохраняются между запусками")
        self.stop(self.process)
        self.start(demo=False)
        self.assertEqual(self.client.login("engineer", "Axiom-client-demo-83")[0], 303)
        self.assertIn("Данные сохраняются между запусками", self.client.request(quote)[2])

    def test_empty_database_without_demo_flag_has_no_accounts(self):
        self.stop(self.process)
        self.dbpath = Path(self.temp.name) / "empty.sqlite3"
        self.start(demo=False)
        self.assertNotIn("Axiom-client-demo-83", self.client.request("/login")[2])
        self.assertEqual(self.client.login("engineer", "Axiom-client-demo-83")[0], 401)
        with sqlite3.connect(self.dbpath) as db:
            self.assertEqual(db.execute("select count(*) from users").fetchone(), (0,))


if __name__ == "__main__":
    unittest.main()
