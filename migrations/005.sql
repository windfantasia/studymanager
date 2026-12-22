CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','parent','child')),
  salt TEXT NOT NULL,
  digest TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1
);
