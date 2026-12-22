import type { DatabaseSync } from 'node:sqlite'
import type { User } from '../shared/model.ts'

export function saveMaterial(db: DatabaseSync, user: User, input: Record<string, unknown>) {
  if (user.role !== 'parent') return 403
  const { id, subject, book = '' } = input
  if (input.action === 'archive') {
    if (typeof id !== 'number' || !Number.isSafeInteger(id)) return 400
    return db.prepare('UPDATE materials SET archived=1 WHERE family=? AND id=? AND archived=0')
      .run(user.family, id).changes ? 200 : 404
  }
  if (typeof subject !== 'string' || !subject.trim() || subject.trim().length > 30 ||
      typeof book !== 'string' || book.trim().length > 80) return 400
  const result = db.prepare(`INSERT INTO materials(family,subject,book) VALUES (?,?,?)
    ON CONFLICT(family,subject,book) DO UPDATE SET archived=0 WHERE archived=1`)
    .run(user.family, subject.trim(), book.trim())
  return result.changes ? 200 : 409
}
