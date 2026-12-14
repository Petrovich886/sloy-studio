PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, handle TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('customer','admin')),
  salt BLOB NOT NULL, verifier BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  fingerprint TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0), stock INTEGER NOT NULL CHECK (stock BETWEEN 0 AND 999)
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, owner_id INTEGER NOT NULL REFERENCES users(id),
  record_id INTEGER NOT NULL REFERENCES records(id), price INTEGER NOT NULL CHECK (price > 0),
  status TEXT NOT NULL CHECK (status IN ('reserved','ready','collected','cancelled')),
  created TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_per_customer
  ON reservations(owner_id, record_id) WHERE status IN ('reserved','ready');
CREATE INDEX IF NOT EXISTS active_by_record ON reservations(record_id, status);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY, actor_id INTEGER NOT NULL REFERENCES users(id),
  record_id INTEGER NOT NULL REFERENCES records(id),
  reservation_id INTEGER REFERENCES reservations(id),
  action TEXT NOT NULL, at TEXT NOT NULL,
  old_stock INTEGER, new_stock INTEGER
);
