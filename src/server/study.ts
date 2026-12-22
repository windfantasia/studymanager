import { accounts, hasLegacy } from './accounts.ts'
import { seoulDay } from '../shared/calendar.ts'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { transitions, type Task, type User, type Dashboard, type DeletedTask, type Material } from '../shared/model.ts'

export function openStudy(path: string) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000')
  for (const file of ['001.sql', '002.sql', '003.sql', '004.sql', '005.sql']) {
    db.exec(readFileSync(new URL('../../migrations/' + file, import.meta.url), 'utf8'))
  }
  return db
}

export function seed(db: DatabaseSync, now = Date.now()) {
  const day = seoulDay(now)
  db.prepare(`INSERT INTO tasks(family,child,day,title,points)
    SELECT 'home','child',?,'수학 연산 2쪽 풀기',10 WHERE NOT EXISTS(SELECT 1 FROM tasks)`).run(day)
}

export function dashboard(db: DatabaseSync, user: User, selected?:string): Dashboard {
  const list = accounts(db,user)
  const children = list.filter(a => a.role === 'child')
  const childId = user.role === 'child' ? user.id : user.role === 'parent'
    ? children.find(a => a.id === selected)?.id ?? children[0]?.id ?? (selected === undefined ? 'child' : '') : ''
  const name = String(db.prepare('SELECT name FROM accounts WHERE id=?').get(user.id)?.name ?? '')
  const tasks = db.prepare(`SELECT t.id, m.subject, m.book, title, day, points, state, version,
    coalesce(sum(ended-started),0) elapsed,
    max(CASE WHEN ended IS NULL THEN started END) started
    FROM tasks t LEFT JOIN sessions s ON s.task=t.id
    LEFT JOIN plan_tasks pt ON pt.task=t.id
    LEFT JOIN plan_materials pm ON pm.plan=pt.plan
    LEFT JOIN materials m ON m.id=pm.material AND m.family=t.family
    WHERE t.family=? AND child=?
    AND NOT EXISTS (SELECT 1 FROM deleted_tasks d WHERE d.task=t.id)
    GROUP BY t.id ORDER BY day,t.id`)
    .all(user.family, childId) as unknown as Task[]
  const row = db.prepare(`SELECT coalesce(sum(amount),0) balance FROM credits c
    JOIN tasks t ON t.id=c.task WHERE family=? AND child=?
    AND NOT EXISTS (SELECT 1 FROM deleted_tasks d WHERE d.task=t.id)`)
    .get(user.family, childId)!
  const materials = user.role === 'parent' ? db.prepare(
    'SELECT id, subject, book FROM materials WHERE family=? AND archived=0 ORDER BY subject, book'
  ).all(user.family) as unknown as Material[] : []
  const deleted = user.role === 'parent' ? db.prepare(`
    SELECT id,title,day,version,state,points FROM tasks t JOIN deleted_tasks d ON t.id=d.task
    WHERE family=? AND child=? ORDER BY d.deleted_at DESC,t.id DESC`).all(user.family,childId) as unknown as DeletedTask[] : []
  return { name, accounts:list, childId, legacy:user.role !== 'child' && hasLegacy(db), role: user.role, tasks, materials, deleted, balance: Number(row.balance), now: Date.now() }
}

export function change(db: DatabaseSync, user: User, id: number, version: number,
                       action: string, now = Date.now()) {
  const trash = action === 'delete' || action === 'restore'
  if (!trash && !Object.hasOwn(transitions, action)) return 400
  const rule = transitions[action as keyof typeof transitions]
  if ((trash ? 'parent' : rule.role) !== user.role) return 403
  db.exec('BEGIN IMMEDIATE')
  try {
    const task = db.prepare('SELECT * FROM tasks WHERE id=? AND family=?').get(id, user.family)
    if (!task || (user.role === 'child' && task.child !== user.id)) return 404
    if (task.version !== version) return 409
    const deleted = !!db.prepare('SELECT 1 FROM deleted_tasks WHERE task=?').get(id)
    if (deleted !== (action === 'restore')) return 409
    if (trash) {
      if (action === 'restore') {
        db.prepare('DELETE FROM deleted_tasks WHERE task=?').run(id)
      } else {
        db.prepare('INSERT INTO deleted_tasks VALUES(?,?,?)').run(id,user.id,now)
        if (task.state === 'active') {
          db.prepare('UPDATE sessions SET ended=? WHERE task=? AND ended IS NULL').run(now,id)
          db.prepare("UPDATE tasks SET state='retry' WHERE id=?").run(id)
        }
      }
      db.prepare('UPDATE tasks SET version=version+1 WHERE id=?').run(id)
      db.exec('COMMIT')
      return 200
    }
    if (!rule.from.some(s => s === task.state)) return 409
    if (action === 'start') {
      db.prepare('INSERT INTO sessions(task,started) VALUES(?,?)').run(id, now)
    } else if (action === 'submit') {
      db.prepare('UPDATE sessions SET ended=? WHERE task=? AND ended IS NULL').run(now,id)
    } else {
      db.prepare('INSERT INTO approvals VALUES(?,?,?,?)').run(id,user.id,action,now)
      if (action === 'approve') db.prepare('INSERT INTO credits VALUES(?,?,?)').run(id,task.points,now)
    }
    db.prepare('UPDATE tasks SET state=?, version=version+1 WHERE id=?').run(rule.to,id)
    db.exec('COMMIT')
    return 200
  } finally {
    if (db.isTransaction) db.exec('ROLLBACK')
  }
}
