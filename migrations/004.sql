CREATE TABLE IF NOT EXISTS deleted_tasks (
  task INTEGER PRIMARY KEY REFERENCES tasks(id),
  parent TEXT NOT NULL,
  deleted_at INTEGER NOT NULL
);
