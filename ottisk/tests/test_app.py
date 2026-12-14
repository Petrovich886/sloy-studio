import concurrent.futures
from contextlib import closing
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from app import make_server, connection


class Client:
    def __init__(self, port):
        self.port = port
        self.cookie = ""
        self.csrf = ""

    def req(self, path, data=None, *, csrf=True, headers=None):
        method = "GET" if data is None else "POST"
        h = {"Cookie": self.cookie}
        if data is not None:
            h["Content-Type"] = "application/json"
            if csrf:
                h["X-CSRF-Token"] = self.csrf
            data = json.dumps(data, ensure_ascii=True).encode()
        h.update(headers or {})
        with closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)) as c:
            c.request(method, path, body=data, headers=h)
            response = c.getresponse()
            set_cookie = response.getheader("Set-Cookie")
            if set_cookie:
                self.cookie = set_cookie.split(";", 1)[0]
            raw = response.read()
            value = json.loads(raw) if "application/json" in response.getheader("Content-Type") else raw
            return response.status, value

    def login(self, who):
        status, me = self.req("/api/login", {"name": who, "password": f"demo-{who}"})
        if status != 200:
            raise AssertionError((status, me))
        self.csrf = me["csrf"]
        return me


class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.path = Path(cls.tmp.name) / "test.db"
        cls.srv = make_server(cls.path, 0)
        cls.thread = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.thread.join(timeout=2)
        cls.tmp.cleanup()

    def client(self):
        return Client(self.srv.server_port)

    def setUp(self):
        with connection(self.path) as db:
            db.execute("DELETE FROM designs")
            db.execute("DELETE FROM sessions")

    def create(self, artist, **kw):
        sample = dict(title="Тест №1", preset=2, ink=4, swap=True, x=-24, y=24)
        sample.update(kw)
        status, doc = artist.req("/api/designs", sample)
        self.assertEqual(status, 201, doc)
        return doc

    def test_editor_assets_and_admin_shell(self):
        c = self.client()
        for name in ("/", "/workshop.html", "/art.js", "/press.js", "/connect.css", "/Oswald_700Bold.woff"):
            code,data = c.req(name)
            self.assertEqual(code, 200)
            self.assertTrue(data)
        self.assertIn(b"save-design",c.req("/")[1])
        self.assertEqual(c.req("/app.py")[0],404)
        self.assertEqual(c.req("/../app.py")[0],404)

    def test_auth_and_hardening(self):
        c = self.client()
        self.assertEqual(c.req("/api/designs")[0],401)
        self.assertEqual(c.req("/api/login",{"name":"artist","password":"wrong"})[0],401)
        self.assertEqual(c.req("/api/gallery",headers={"Host":"invalid.example"})[0],400)
        self.assertEqual(c.req("/api/login",{"name":"artist","password":"demo-artist"},headers={"Origin":"http://invalid.example"})[0],403)
        self.assertEqual(c.login("artist")["role"],"artist")
        self.assertEqual(c.req("/api/designs",{},csrf=False)[0],403)
        self.assertEqual(c.req("/api/review")[0],403)
        self.assertEqual(c.req("/api/logout",{})[0],200)
        self.assertIsNone(c.req("/api/session")[1])

    def test_save_recovers_exact_state_and_guards_ownership(self):
        a,g = self.client(),self.client()
        a.login("artist")
        g.login("guest")
        doc = self.create(a)
        id = doc["id"]
        status,saved = a.req(f"/api/designs/{id}/open")
        self.assertEqual(status,200)
        self.assertEqual([saved[k] for k in ("preset","ink","swap","x","y")], [2,4,True,-24,24])
        self.assertEqual(g.req("/api/designs")[1], [])
        self.assertEqual(g.req(f"/api/designs/{id}/open")[0],404)
        self.assertEqual(g.req(f"/api/designs/{id}/submit",{})[0],404)

    def test_review_and_gallery_public_projection(self):
        a,h,g = self.client(),self.client(),self.client()
        a.login("artist"); h.login("curator")
        doc = self.create(a)
        id = doc["id"]
        self.assertEqual(h.req("/api/review")[1],[])
        self.assertEqual(h.req(f"/api/designs/{id}/review",{"status":"approved","note":"Принято"})[0],409)
        self.assertEqual(a.req(f"/api/designs/{id}/submit",{})[1]["status"],"pending")
        self.assertEqual(a.req(f"/api/designs/{id}/submit",{})[0],409)
        self.assertEqual(g.req("/api/gallery")[1],[])
        self.assertEqual(a.req(f"/api/designs/{id}/review",{"status":"approved","note":"Принято"})[0],403)
        self.assertEqual(h.req(f"/api/designs/{id}/review",{"status":"approved","note":"Принято"})[0],200)
        self.assertEqual(h.req(f"/api/designs/{id}/review",{"status":"rejected","note":"Второе решение"})[0],409)
        self.assertEqual(a.req("/api/designs")[1][0]["note"],"Принято")
        self.assertEqual(set(g.req("/api/gallery")[1][0]),{"id","title","preset","ink","swap","x","y"})

    def test_rejected_work_not_published_and_state_validated(self):
        a,h = self.client(),self.client()
        a.login("artist");h.login("curator")
        okay = dict(title="Плакат",preset=2,ink=4,swap=False,x=0,y=0)
        for k,v in (("preset",3),("ink",5),("x",25),("y",-25),("swap",1),("x",True),("title","\n")):
            self.assertEqual(a.req("/api/designs",dict(okay,**{k:v}))[0],400)
        id = self.create(a)["id"]
        a.req(f"/api/designs/{id}/submit",{})
        self.assertEqual(h.req(f"/api/designs/{id}/review",{"status":"rejected","note":""})[0],400)
        self.assertEqual(h.req(f"/api/designs/{id}/review",{"status":"rejected","note":"Попробуйте другой цвет"})[0],200)
        self.assertEqual(a.req("/api/gallery")[1],[])
        self.assertEqual(a.req("/api/designs")[1][0]["status"],"rejected")

    def test_parallel_review_has_one_decision(self):
        a,h,j = self.client(),self.client(),self.client()
        a.login("artist");h.login("curator");j.login("curator")
        id = self.create(a)["id"]
        a.req(f"/api/designs/{id}/submit", {})
        def review(client, status):
            return client.req(f"/api/designs/{id}/review",{"status":status,"note":"Проверено"})[0]
        with concurrent.futures.ThreadPoolExecutor(2) as e:
            codes = [e.submit(review,h,"approved"),e.submit(review,j,"rejected")]
            self.assertEqual(sorted(f.result() for f in codes), [200,409])


if __name__ == "__main__":
    unittest.main()
