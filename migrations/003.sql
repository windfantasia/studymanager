CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY, family TEXT NOT NULL,
  subject TEXT NOT NULL, book TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
  UNIQUE(family, subject, book)
);
CREATE TABLE IF NOT EXISTS plan_materials (
  plan INTEGER PRIMARY KEY REFERENCES study_plans(id),
  material INTEGER NOT NULL REFERENCES materials(id)
);
