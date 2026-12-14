"""SQLite reservation rules for a fictional record shop."""
from contextlib import contextmanager
from datetime import datetime, timezone
from hashlib import scrypt, sha256
from hmac import compare_digest
from pathlib import Path
import json
import secrets
import sqlite3
import time

ROOT = Path(__file__).resolve().parent
ACTIVE = ("reserved", "ready")
STATES = {"reserved": ("ready", "cancelled"), "ready": ("collected", "cancelled")}
TTL = 4 * 60 * 60
FAKE_SALT = b"not-an-account!!"


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def password_hash(password, salt):
    return scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def digest(token):
    return sha256(token.encode()).hexdigest()


class Store:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as c:
            c.execute("PRAGMA journal_mode=WAL")
            c.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
        raw = (ROOT / "dist/releases.js").read_text(encoding="utf-8")
        releases = json.loads(raw[raw.index("["):raw.rindex("]") + 1])
        with self.transaction() as c:
            c.executemany(
                "INSERT OR IGNORE INTO records(id,title,artist,price,stock) VALUES(?,?,?,?,?)",
                [(r["id"], r["name"], r["artist"], r["price"], 1 if r["id"] == 1 else 3)
                 for r in releases],
            )

    @contextmanager
    def connect(self):
        c = sqlite3.connect(self.path, timeout=5, isolation_level=None)
        try:
            c.row_factory = sqlite3.Row
            c.execute("PRAGMA foreign_keys=ON")
            yield c
        finally:
            c.close()

    @contextmanager
    def transaction(self):
        with self.connect() as c:
            c.execute("BEGIN IMMEDIATE")
            try:
                yield c
            except BaseException:
                c.rollback()
                raise
            else:
                c.commit()

    def seed_demo(self):
        """Only CLI calls this. Passwords are random and returned once; no default credentials."""
        with self.transaction() as c:
            if c.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                return {}
            accounts = {"buyer": "customer", "listener": "customer", "staff": "admin"}
            credentials = {}
            for handle, role in accounts.items():
                password, salt = secrets.token_urlsafe(16), secrets.token_bytes(16)
                c.execute("INSERT INTO users(handle,role,salt,verifier) VALUES(?,?,?,?)",
                          (handle, role, salt, password_hash(password, salt)))
                credentials[handle] = password
            return credentials

    def login(self, handle, password):
        if not isinstance(handle, str) or not isinstance(password, str) or not 1 <= len(handle) <= 32 or not 1 <= len(password) <= 128:
            raise Problem(400, "Укажите логин и пароль.")
        with self.connect() as c:
            user = c.execute("SELECT * FROM users WHERE handle=?", (handle.strip(),)).fetchone()
        calculated = password_hash(password, user["salt"] if user else FAKE_SALT)
        if not compare_digest(calculated, user["verifier"] if user else bytes(32)) or user is None:
            raise Problem(401, "Неверный логин или пароль.")
        ts = int(time.time())
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        with self.transaction() as c:
            c.execute("DELETE FROM sessions WHERE expires <= ?", (ts,))
            c.execute("INSERT INTO sessions VALUES(?,?,?,?)", (digest(token), user["id"], csrf, ts + TTL))
        return token

    def session(self, token):
        if token and len(token) == 43:
            with self.connect() as c:
                r = c.execute(
                    "SELECT u.id,u.handle,u.role,s.csrf FROM sessions s "
                    "JOIN users u ON u.id=s.user_id WHERE fingerprint=? AND expires>?",
                    (digest(token), int(time.time())),
                ).fetchone()
                return dict(r) if r else None
        return None

    def logout(self, token):
        with self.transaction() as c:
            c.execute("DELETE FROM sessions WHERE fingerprint=?", (digest(token),))

    @staticmethod
    def _inventory(c):
        return [dict(r) for r in c.execute("""
            SELECT r.id,r.title,r.artist,r.price,r.stock,COUNT(q.id) AS held,
                   r.stock-COUNT(q.id) AS available
              FROM records r LEFT JOIN reservations q
                ON q.record_id=r.id AND q.status IN ('reserved','ready')
             GROUP BY r.id ORDER BY r.id
        """)]

    def catalog(self):
        with self.connect() as c:
            return [{k: v for k, v in r.items() if k not in ("stock", "held")}
                    for r in self._inventory(c)]

    @staticmethod
    def _get(c, reservation_id, owner_id=None):
        where = "WHERE q.id=?"
        args = (reservation_id,)
        if owner_id is not None:
            where += " AND q.owner_id=?"
            args += (owner_id,)
        r = c.execute(
            "SELECT q.*,r.title,r.artist,u.handle AS owner FROM reservations q "
            "JOIN records r ON r.id=q.record_id JOIN users u ON u.id=q.owner_id " + where, args
        ).fetchone()
        if r is None:
            raise Problem(404, "Бронь не найдена.")
        return Store._receipt(c, r, owner_id is None)

    @staticmethod
    def _receipt(c, r, admin=False):
        out = dict(r)
        out.pop("owner_id")
        if not admin:
            out.pop("owner")
        out["history"] = [dict(step) for step in c.execute("""
            SELECT a.action,a.at,u.role FROM audit a JOIN users u ON u.id=a.actor_id
            WHERE a.reservation_id=? ORDER BY a.id
        """, (r["id"],))]
        return out

    @staticmethod
    def _journal(c, actor, record, reservation, action, before=None, after=None):
        c.execute("""INSERT INTO audit(actor_id,record_id,reservation_id,action,at,old_stock,new_stock)
                     VALUES(?,?,?,?,?,?,?)""", (actor, record, reservation, action, now(), before, after))

    def reservations(self, owner_id=None):
        with self.connect() as c:
            where, args = (" WHERE q.owner_id=?", (owner_id,)) if owner_id is not None else ("", ())
            rows = c.execute("SELECT q.*,r.title,r.artist,u.handle AS owner FROM reservations q "
                             "JOIN records r ON r.id=q.record_id JOIN users u ON u.id=q.owner_id"
                             + where + " ORDER BY q.id DESC", args).fetchall()
            return [self._receipt(c, r, owner_id is None) for r in rows]

    def reserve(self, actor, record_id):
        if type(record_id) is not int or not 1 <= record_id <= 8:
            raise Problem(400, "Выберите пластинку из каталога.")
        with self.transaction() as c:
            row = next(r for r in self._inventory(c) if r["id"] == record_id)
            if c.execute("""SELECT 1 FROM reservations WHERE owner_id=? AND record_id=?
                          AND status IN ('reserved','ready')""", (actor, record_id)).fetchone():
                raise Problem(409, "У вас уже есть активная бронь этой пластинки.")
            if row["available"] < 1:
                raise Problem(409, "Свободных экземпляров не осталось.")
            rid = c.execute("""INSERT INTO reservations(receipt,owner_id,record_id,price,status,created)
                              VALUES(?,?,?,?,'reserved',?)""",
                            ("OB-" + secrets.token_hex(6).upper(), actor, record_id, row["price"], now())).lastrowid
            self._journal(c, actor, record_id, rid, "reserved")
            return self._get(c, rid, actor)

    def transition(self, actor, rid, target, admin=False):
        with self.transaction() as c:
            r = self._get(c, rid, None if admin else actor)
            if target not in STATES.get(r["status"], ()) or (not admin and target != "cancelled"):
                raise Problem(409, "Этот статус нельзя изменить таким способом.")
            if target == "collected":
                c.execute("UPDATE records SET stock=stock-1 WHERE id=?", (r["record_id"],))
            c.execute("UPDATE reservations SET status=? WHERE id=?", (target, rid))
            self._journal(c, actor, r["record_id"], rid, target)
            return self._get(c, rid, None if admin else actor)

    def set_stock(self, actor, record_id, stock):
        if type(stock) is not int or not 0 <= stock <= 999:
            raise Problem(400, "Остаток должен быть целым числом от 0 до 999.")
        with self.transaction() as c:
            r = next((r for r in self._inventory(c) if r["id"] == record_id), None)
            if r is None:
                raise Problem(404, "Пластинка не найдена.")
            if stock < r["held"]:
                raise Problem(409, "Остаток нельзя уменьшить ниже количества действующих броней.")
            if stock != r["stock"]:
                c.execute("UPDATE records SET stock=? WHERE id=?", (stock, record_id))
                self._journal(c, actor, record_id, None, "stock", r["stock"], stock)
            return next(r for r in self._inventory(c) if r["id"] == record_id)

    def admin(self):
        with self.connect() as c:
            inv = self._inventory(c)
            inventory_history = [dict(r) for r in c.execute("""
                SELECT a.old_stock,a.new_stock,a.at,r.title
                FROM audit a JOIN records r ON r.id=a.record_id
                WHERE a.action='stock' ORDER BY a.id DESC LIMIT 30
            """)]
        return {"records": inv, "reservations": self.reservations(), "stock_history": inventory_history}
