import type { DatabaseSync } from 'node:sqlite'
import type { User } from '../shared/model.ts'
import { sevenDays } from '../shared/calendar.ts'

export function registerPlan(db: DatabaseSync, user: User, input: Record<string, unknown>) {
  if (user.role !== 'parent') return 403
  const { title, points, days } = input
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 100 ||
      typeof points !== 'number' || !Number.isSafeInteger(points) || points < 1 ||
      !Array.isArray(days) || !days.length || days.length > 7 ||
      !days.every(day => typeof day === 'string' && sevenDays(day).length === 7)) return 400

  const dates = [...new Set<string>(days)].sort()
  const week = sevenDays(dates[0])
  if (dates.length !== days.length || !dates.every(day => week.includes(day))) return 400

  // The prototype has one child per family. Never trust a client-supplied child ID.
  const child = 'child'
  db.exec('BEGIN IMMEDIATE')
  try {
    const { materialId } = input
    if (materialId != null && (typeof materialId !== 'number' || !Number.isSafeInteger(materialId) ||
        !db.prepare('SELECT id FROM materials WHERE family=? AND id=? AND archived=0')
          .get(user.family, materialId))) return 400
    const plan = db.prepare(`INSERT INTO study_plans(family,child,parent,title,points,days,created)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(family,child,title,days) DO NOTHING`)
      .run(user.family, child, user.id, title.trim(), points, JSON.stringify(dates), Date.now())
    if (!plan.changes) return 409
    if (typeof materialId === 'number') {
      db.prepare('INSERT INTO plan_materials(plan,material) VALUES(?,?)').run(plan.lastInsertRowid, materialId)
    }
    const insert = db.prepare('INSERT INTO tasks(family,child,day,title,points) VALUES(?,?,?,?,?)')
    const link = db.prepare('INSERT INTO plan_tasks(plan,task) VALUES(?,?)')
    for (const day of dates) {
      const task = insert.run(user.family, child, day, title.trim(), points)
      link.run(plan.lastInsertRowid, task.lastInsertRowid)
    }
    db.exec('COMMIT')
    return 200
  } finally {
    if (db.isTransaction) db.exec('ROLLBACK')
  }
}
