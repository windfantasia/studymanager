CREATE TABLE IF NOT EXISTS study_plans (
  id INTEGER PRIMARY KEY,
  family TEXT NOT NULL, child TEXT NOT NULL, parent TEXT NOT NULL,
  title TEXT NOT NULL, points INTEGER NOT NULL CHECK(points > 0),
  days TEXT NOT NULL, created INTEGER NOT NULL,
  UNIQUE(family, child, title, days)
);
CREATE TABLE IF NOT EXISTS plan_tasks (
  plan INTEGER NOT NULL REFERENCES study_plans(id),
  task INTEGER PRIMARY KEY REFERENCES tasks(id)
);
