BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS notes (
  task INTEGER PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rewards (
  id INTEGER PRIMARY KEY, family TEXT NOT NULL, child TEXT NOT NULL,
  name TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0),
  UNIQUE(family,child,name)
);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY, reward INTEGER NOT NULL REFERENCES rewards(id),
  status TEXT NOT NULL DEFAULT 'pending', at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_reward ON requests(reward) WHERE status='pending';
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY, family TEXT NOT NULL, child TEXT NOT NULL,
  amount INTEGER NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL,
  task INTEGER REFERENCES tasks(id) ON DELETE CASCADE, credit INTEGER UNIQUE, request INTEGER UNIQUE
);
CREATE INDEX IF NOT EXISTS ledger_child ON ledger(family,child,id);
INSERT INTO ledger(family,child,amount,reason,at,credit,task)
 SELECT t.family,t.child,c.amount,'과제 승인 · '||t.title,c.at,t.id,t.id
 FROM credits c JOIN tasks t ON t.id=c.task
 WHERE NOT EXISTS (SELECT 1 FROM ledger WHERE credit=t.id) ORDER BY c.at;
CREATE TABLE IF NOT EXISTS upgrades (version INTEGER PRIMARY KEY);
INSERT INTO ledger(family,child,amount,reason,at,task)
 SELECT t.family,t.child,-c.amount,'적립 취소 · '||t.title,d.deleted_at,t.id
 FROM deleted_tasks d JOIN tasks t ON t.id=d.task JOIN credits c ON c.task=t.id
 WHERE NOT EXISTS (SELECT 1 FROM upgrades WHERE version=8);
INSERT OR IGNORE INTO upgrades VALUES(8);
CREATE TRIGGER IF NOT EXISTS record_credit AFTER INSERT ON credits BEGIN
 INSERT INTO ledger(family,child,amount,reason,at,credit,task)
 SELECT family,child,NEW.amount,'과제 승인 · '||title,NEW.at,id,id FROM tasks WHERE id=NEW.task;
END;
COMMIT;
