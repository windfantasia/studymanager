CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  family TEXT NOT NULL, child TEXT NOT NULL, day TEXT NOT NULL,
  title TEXT NOT NULL, points INTEGER NOT NULL CHECK(points > 0),
  state TEXT NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','active','pending','retry','done')),
  version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
  task INTEGER REFERENCES tasks(id) NOT NULL,
  started INTEGER NOT NULL, ended INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active ON sessions(task) WHERE ended IS NULL;
CREATE TABLE IF NOT EXISTS approvals (
  task INTEGER REFERENCES tasks(id) NOT NULL, parent TEXT NOT NULL,
  decision TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS credits (
  task INTEGER PRIMARY KEY REFERENCES tasks(id),
  amount INTEGER NOT NULL, at INTEGER NOT NULL
);
