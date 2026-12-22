-- A stale browser request must never target a new assignment with a recycled ID.
CREATE TABLE IF NOT EXISTS task_sequence (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  last_id INTEGER NOT NULL
);
INSERT OR IGNORE INTO task_sequence SELECT 1, coalesce(max(id),0) FROM tasks;
CREATE TRIGGER IF NOT EXISTS track_task_id AFTER INSERT ON tasks
BEGIN
  UPDATE task_sequence SET last_id=max(last_id,NEW.id);
END;
