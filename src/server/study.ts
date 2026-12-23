import { balance, records } from './rewards.ts'
import { accounts, hasLegacy } from './accounts.ts'
import { seoulDay } from '../shared/calendar.ts'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { transitions, type Task, type User, type Dashboard, type DeletedTask, type Material } from '../shared/model.ts'

export function openStudy(path: string) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000')
  for (const file of ['001.sql', '002.sql', '003.sql', '004.sql', '005.sql', '006.sql', '007.sql', '008.sql', '009.sql', '010.sql', '011.sql']) {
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
  const tasks = db.prepare(`SELECT t.id, tt.first, tt.last, n.body note, c.at approvedAt, m.id materialId, si.series, si.weekdays, si.until_day untilDay, m.subject, m.book, title, day, points, state, version,
    coalesce(sum(ended-started),0) elapsed,
    max(CASE WHEN ended IS NULL THEN started END) started
    FROM tasks t LEFT JOIN sessions s ON s.task=t.id
    LEFT JOIN task_times tt ON tt.task=t.id
    LEFT JOIN notes n ON n.task=t.id LEFT JOIN credits c ON c.task=t.id
    LEFT JOIN plan_tasks pt ON pt.task=t.id
    LEFT JOIN plan_materials pm ON pm.plan=pt.plan
    LEFT JOIN schedule_items si ON si.task=t.id
    LEFT JOIN materials m ON m.id=CASE WHEN si.task IS NULL THEN pm.material ELSE si.material END AND m.family=t.family
    WHERE t.family=? AND child=?
    AND NOT EXISTS (SELECT 1 FROM deleted_tasks d WHERE d.task=t.id)
    GROUP BY t.id ORDER BY day,t.id`)
    .all(user.family, childId) as unknown as Task[]
  const materials = user.role === 'parent' ? db.prepare(
    'SELECT id, subject, book FROM materials WHERE family=? AND archived=0 ORDER BY subject, book'
  ).all(user.family) as unknown as Material[] : []
  const deleted = user.role === 'parent' ? db.prepare(`
    SELECT t.id,title,day,version,state,points,si.series FROM tasks t JOIN deleted_tasks d ON t.id=d.task LEFT JOIN schedule_items si ON si.task=t.id
    WHERE family=? AND child=? ORDER BY d.deleted_at DESC,t.id DESC`).all(user.family,childId) as unknown as DeletedTask[] : []
  const epi=user.role==='parent' ? {
    epiUrl:String(db.prepare('SELECT url FROM epi_sources WHERE parent=?').get(user.id)?.url ?? ''),
    epiTasks:db.prepare('SELECT e.* FROM epi_tasks e JOIN tasks t ON t.id=e.task WHERE t.family=? AND t.child=?')
      .all(user.family,childId) as unknown as Dashboard['epiTasks']
  } : {}
  return { ...epi, name, accounts:list, childId, legacy:user.role !== 'child' && hasLegacy(db), role: user.role, tasks, materials, deleted, ...records(db,user.family,childId), now: Date.now() }
}

// Called inside the task transition transaction after role, version and trash checks.
function purgeTask(db: DatabaseSync, id: number) {
  const plan = db.prepare('SELECT plan FROM plan_tasks WHERE task=?').get(id)
  for (const table of ['sessions','approvals','credits','deleted_tasks','plan_tasks']) {
    db.prepare(`DELETE FROM ${table} WHERE task=?`).run(id)
  }
  db.prepare('DELETE FROM tasks WHERE id=?').run(id)
  if (plan && !db.prepare('SELECT 1 FROM plan_tasks WHERE plan=?').get(plan.plan)) {
    db.prepare('DELETE FROM plan_materials WHERE plan=?').run(plan.plan)
    db.prepare('DELETE FROM study_plans WHERE id=?').run(plan.plan)
  }
}

export function change(db: DatabaseSync, user: User, id: number, version: number,
                       action: string, now = Date.now()) {
  const trash = action === 'delete' || action === 'restore' || action === 'purge'
  if (!trash && !Object.hasOwn(transitions, action)) return 400
  const rule = transitions[action as keyof typeof transitions]
  if ((trash ? 'parent' : rule.role) !== user.role) return 403
  db.exec('BEGIN IMMEDIATE')
  try {
    const task = db.prepare('SELECT * FROM tasks WHERE id=? AND family=?').get(id, user.family)
    if (!task || (user.role === 'child' && task.child !== user.id)) return 404
    if (task.version !== version) return 409
    const deleted = !!db.prepare('SELECT 1 FROM deleted_tasks WHERE task=?').get(id)
    if (deleted !== (action === 'restore' || action === 'purge')) return 409
    if (action === 'purge') {
      purgeTask(db,id)
      db.exec('COMMIT')
      return 200
    }
    if (trash) {
      if(task.state==='done') {
        const credit=db.prepare('SELECT amount FROM credits WHERE task=?').get(id)
        if(!credit) return 409
        const restore=action==='restore'
        const amount=Number(credit.amount)*(restore?1:-1)
        if(!restore && balance(db,user.family,String(task.child))+amount<0) return 422
        db.prepare('INSERT INTO ledger(family,child,amount,reason,at,task) VALUES(?,?,?,?,?,?)')
          .run(user.family,task.child,amount,(restore?'적립 복원 · ':'적립 취소 · ')+task.title,now,id)
      }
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
