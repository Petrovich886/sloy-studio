PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('visitor','admin')),
    salt BLOB NOT NULL, verifier BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL, expiry INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expiry);
CREATE TABLE IF NOT EXISTS windows (
    id INTEGER PRIMARY KEY, place TEXT NOT NULL,
    starts TEXT NOT NULL, ends TEXT NOT NULL CHECK (ends > starts),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 80),
    note TEXT NOT NULL CHECK (length(note) <= 360),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled')),
    revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS windows_status_time ON windows(status,starts);
CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    window_id INTEGER NOT NULL REFERENCES windows(id), UNIQUE(user_id,window_id)
);
