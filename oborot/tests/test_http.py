import json
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier, Thread
import unittest

from app import server_for
from store import Store


class Client:
    def __init__(self, port):
        self.port = port
        self.cookie = ""
        self.csrf = ""

    def call(self, path, *, body=None, method=None, headers=None):
        connection = HTTPConnection("127.0.0.1", self.port, timeout=6)
        hs = {}
        if self.cookie:
            hs["Cookie"] = self.cookie
        if self.csrf:
            hs["X-CSRF"] = self.csrf
        if body is not None:
            hs["Content-Type"] = "application/json"
        hs.update(headers or {})
        try:
            connection.request(method or ("POST" if body is not None else "GET"), path,
                               json.dumps(body) if body is not None else None, hs)
            response = connection.getresponse()
            content = response.read()
            cookie = response.getheader("Set-Cookie")
            if cookie:
                self.cookie = cookie.partition(";")[0]
            return response.status, content, response.headers
        finally:
            connection.close()

    def api(self, path, body=None, **kw):
        code, payload, _ = self.call("/api/" + path, body=body, **kw)
        return code, json.loads(payload)

    def login(self, handle, password):
        code, result = self.api("login", {"handle": handle, "password": password})
        if code != 200:
            raise AssertionError(f"Failed login: {code}: {result}")
        assert result == {"ok": True}
        code, payload = self.api("session")
        self.csrf = payload["user"]["csrf"]
        return payload["user"]


class VinylHTTP(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Path(self.tmp.name) / "stock.sqlite3"
        self.store = Store(self.db)
        self.passwords = self.store.seed_demo()
        assert set(self.passwords) == {"buyer", "listener", "staff"}
        self.server = server_for(self.store)
        self.addCleanup(self.server.server_close)
        self.thread = Thread(target=self.server.serve_forever, kwargs={"poll_interval": .01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop)
        self.client = self.new()

    def stop(self):
        self.server.shutdown()
        self.thread.join(timeout=3)

    def new(self, account=None):
        u = Client(self.server.server_port)
        if account:
            u.login(account, self.passwords[account])
        return u

    def stock(self, client, rid=1):
        return next(r for r in client.api("catalog")[1] if r["id"] == rid)["available"]

    def test_catalog_static_assets_and_account_links(self):
        code, index, headers = self.client.call("/")
        self.assertEqual(code, 200)
        self.assertIn(b'src="deck.js"', index)
        self.assertIn(b'cabinet.html?view=admin', index)
        self.assertIn(b'cabinet.html', index)
        self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
        status, _, h = self.client.call("/sound/01-1.mp3", method="HEAD")
        self.assertEqual(status, 200)
        self.assertIn("audio", h["Content-Type"])
        c, stock = self.client.api("catalog")
        self.assertEqual((c, len(stock), stock[0]["available"]), (200, 8, 1))
        self.assertNotIn("stock", stock[0])

    def test_database_and_static_directories_are_not_served(self):
        for path in ("/schema.sql", "/store.py", "/data/stock.sqlite3", "/assets/"):
            self.assertEqual(self.client.call(path)[0], 404, path)

    def test_anonymous_and_wrong_roles(self):
        self.assertEqual(self.client.api("reservations")[0], 401)
        self.assertEqual(self.client.api("reservations", {"recordId":1})[0], 401)
        b = self.new("buyer")
        a = self.new("staff")
        self.assertEqual(b.api("admin")[0], 403)
        self.assertEqual(b.api("admin/stock/1", {"stock":0})[0], 403)
        self.assertEqual(a.api("reservations")[0], 403)
        self.assertEqual(a.api("reservations", {"recordId":1})[0], 403)

    def test_cookie_and_revocation(self):
        c, _, headers = self.client.call("/api/login", body={"handle":"buyer","password":self.passwords["buyer"]})
        self.assertEqual(c, 200)
        for attr in ("HttpOnly", "SameSite=Strict", "Max-Age=14400"):
            self.assertIn(attr, headers["Set-Cookie"])
        self.client.csrf = self.client.api("session")[1]["user"]["csrf"]
        old = self.client.cookie
        self.assertEqual(self.client.api("logout", {})[0], 200)
        self.client.cookie = old
        self.assertIsNone(self.client.api("session")[1]["user"])

    def test_unsafe_origin_and_csrf_rejected(self):
        b = self.new("buyer")
        self.assertEqual(b.api("reservations", {"recordId":1}, headers={"Origin":"https://example.invalid"})[0], 403)
        self.assertEqual(b.api("reservations", {"recordId":1}, headers={"X-CSRF":"invalid"})[0], 403)
        self.assertEqual(b.api("reservations", {"recordId":1}, headers={"Content-Type":"text/plain"})[0], 415)
        self.assertEqual(self.client.call("/", headers={"Host":"not-local.invalid"})[0], 403)
        self.assertEqual(self.stock(b), 1)

    def test_ownership_and_customer_cancel(self):
        b = self.new("buyer")
        stranger = self.new("listener")
        code, r = b.api("reservations", {"recordId":1})
        self.assertEqual(code, 201)
        self.assertEqual(r["history"][0]["action"], "reserved")
        self.assertRegex(r["receipt"], r"^OB-[0-9A-F]{12}$")
        self.assertNotIn("owner_id", r)
        self.assertEqual(b.api(f"reservations/{r['id']}")[0], 200)
        self.assertEqual(stranger.api("reservations"), (200, []))
        self.assertEqual(stranger.api(f"reservations/{r['id']}")[0], 404)
        self.assertEqual(stranger.api(f"reservations/{r['id']}/cancel", {})[0], 404)
        self.assertEqual(self.stock(b), 0)
        self.assertEqual(b.api(f"reservations/{r['id']}/cancel", {})[1]["status"], "cancelled")
        self.assertEqual(self.stock(b), 1)
        self.assertEqual(b.api(f"reservations/{r['id']}/cancel", {})[0], 409)
        self.assertEqual(self.stock(b), 1)

    def test_concurrent_last_copy_has_exactly_one_winner(self):
        barrier = Barrier(2, timeout=4)
        clients = [self.new("buyer"), self.new("listener")]
        def race(client):
            barrier.wait()
            return client.api("reservations", {"recordId":1})
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(race, clients))
        self.assertEqual(sorted(code for code, _ in outcomes), [201, 409])
        self.assertEqual(self.stock(clients[0]), 0)
        with self.store.connect() as c:
            self.assertEqual(c.execute("SELECT COUNT(1) FROM reservations").fetchone()[0], 1)

    def test_admin_receipt_and_stock_invariants(self):
        customer, admin = self.new("buyer"), self.new("staff")
        _, r = customer.api("reservations", {"recordId":1})
        rid = r["id"]
        self.assertEqual(admin.api("admin/stock/1", {"stock":0})[0], 409)
        self.assertEqual(admin.api("admin/stock/1", {"stock":2})[1]["available"], 1)
        self.assertEqual(admin.api(f"admin/reservations/{rid}", {"status":"collected"})[0], 409)
        self.assertEqual(admin.api(f"admin/reservations/{rid}", {"status":"ready"})[1]["status"], "ready")
        self.assertEqual(admin.api(f"admin/reservations/{rid}", {"status":"collected"})[1]["status"], "collected")
        self.assertEqual(admin.api(f"admin/reservations/{rid}", {"status":"cancelled"})[0], 409)
        r = customer.api(f"reservations/{rid}")[1]
        self.assertEqual([s["action"] for s in r["history"]], ["reserved","ready","collected"])
        self.assertEqual(self.stock(customer), 1)
        rows = admin.api("admin")[1]
        self.assertEqual(rows["records"][0]["stock"], 1)
        self.assertEqual(rows["stock_history"][0]["new_stock"], 2)

    def test_invalid_inputs_and_duplicate_open_reservation(self):
        customer = self.new("buyer")
        for bad in (True, "1", -1, 999):
            self.assertEqual(customer.api("reservations", {"recordId":bad})[0], 400)
        self.assertEqual(customer.api("reservations", {"recordId":2})[0], 201)
        self.assertEqual(customer.api("reservations", {"recordId":2})[0], 409)
        self.assertEqual(self.stock(customer, 2), 2)

    def test_reopen_keeps_existing_records_and_do_not_reseed_credentials(self):
        user = self.new("buyer")
        _, r = user.api("reservations", {"recordId":1})
        reopened = Store(self.db)
        self.assertEqual(reopened.seed_demo(), {})
        self.assertEqual(reopened.reservations()[0]["receipt"], r["receipt"])
        self.assertEqual(reopened.catalog()[0]["available"], 0)


if __name__ == "__main__":
    unittest.main()
