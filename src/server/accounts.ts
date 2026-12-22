import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Account, User } from '../shared/model.ts'

export function validPassword(role: User['role'], value: unknown): value is string {
  return typeof value === 'string' && value.length <= 128 &&
    (value.trim().length >= 8 || (role === 'child' && /^\d{4}$/.test(value)))
}

function encode(password: string) {
  const salt = randomBytes(16).toString('hex')
  return [salt, scryptSync(password, salt, 32).toString('hex')] as const
}

export function initialize(db: DatabaseSync, password?: string) {
  if (db.prepare("SELECT 1 FROM accounts WHERE role='admin'").get()) return
  if (!validPassword('admin',password)) throw Error('ADMIN_PASSWORD를 8자 이상으로 설정하세요.')
  db.prepare("INSERT INTO accounts(id,family,username,name,role,salt,digest) VALUES('admin','home','admin','관리자','admin',?,?)")
    .run(...encode(password))
}

export function matches(db: DatabaseSync, id: string, password: unknown) {
  if (typeof password !== 'string' || password.length > 128) return false
  const row = db.prepare('SELECT salt,digest FROM accounts WHERE id=? AND enabled=1').get(id)
  const hash = scryptSync(password, String(row?.salt ?? 'missing'), 32)
  return !!row && timingSafeEqual(hash, Buffer.from(String(row.digest),'hex'))
}

export function accounts(db: DatabaseSync, user: User) {
  if (user.role === 'child') return []
  return db.prepare(`SELECT id,username,name,role,enabled FROM accounts
    WHERE family=? AND (role='child' OR (?='admin' AND role='parent')) ORDER BY rowid`)
    .all(user.family,user.role) as unknown as Account[]
}

export function hasLegacy(db: DatabaseSync) {
  return !!db.prepare(`SELECT 1 FROM tasks WHERE family='home' AND child='child'
    AND NOT EXISTS(SELECT 1 FROM accounts WHERE id='child')`).get()
}

export function manage(db: DatabaseSync, actor: User, data: Record<string,unknown>) {
  const {action,role,password,username,name,id} = data
  if (actor.role === 'child') return 403
  if (action === 'create') {
    if (role !== 'child' && !(actor.role === 'admin' && role === 'parent')) return 403
    if (typeof username !== 'string' || !/^[A-Za-z0-9._-]{3,32}$/.test(username) ||
        typeof name !== 'string' || !name.trim() || name.trim().length > 24 ||
        !validPassword(role,password)) return 400
    if (data.legacy && (actor.family !== 'home' || role !== 'child' || !hasLegacy(db))) return 409
    const key = data.legacy ? 'child' : randomUUID()
    return db.prepare(`INSERT INTO accounts(id,family,username,name,role,salt,digest)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(username) DO NOTHING`)
      .run(key,actor.family,username,name.trim(),role,...encode(password)).changes ? 200 : 409
  }
  const target = accounts(db,actor).find(a => a.id === id)
  if (!target) return 403
  if (action === 'reset' && validPassword(target.role,password)) {
    db.prepare('UPDATE accounts SET salt=?,digest=? WHERE id=?').run(...encode(password),target.id)
  } else if (action === 'enable' || action === 'disable') {
    db.prepare('UPDATE accounts SET enabled=? WHERE id=?').run(Number(action === 'enable'),target.id)
  } else if (action !== 'revoke') return 400
  return 200
}

export function updatePassword(db: DatabaseSync, actor: User, password: unknown) {
  if (!validPassword(actor.role,password)) return 400
  db.prepare('UPDATE accounts SET salt=?,digest=? WHERE id=?').run(...encode(password),actor.id)
  return 200
}
