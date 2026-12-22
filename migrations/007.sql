CREATE TABLE IF NOT EXISTS schedule_items (
  task INTEGER PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  material INTEGER REFERENCES materials(id),
  series TEXT,
  weekdays TEXT,
  until_day TEXT
);
CREATE INDEX IF NOT EXISTS schedule_series ON schedule_items(series);
CREATE INDEX IF NOT EXISTS task_dates ON tasks(family,child,day,title);
