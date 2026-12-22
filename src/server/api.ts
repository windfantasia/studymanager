import { saveMaterial } from './materials.ts'
import { registerPlan } from './plans.ts'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { User } from '../shared/model.ts'
import { change, dashboard } from './study.ts'

export function createApi(db: DatabaseSync, parent?: string, child?: string, secure = true) {
  if (!parent || !child || parent === child || parent.length < 8 || (child.length < 8 && !/^\d{4}$/.test(child))) {
    throw new Error('부모는 8자 이상, 자녀는 4자리 숫자 또는 8자 이상으로 서로 다르게 설정하세요.')
  }
  const salt = randomBytes(16)
  const hash = (s: string) => scryptSync(s, salt, 32)
  const passwords = { parent: hash(parent), child: hash(child) }
  const failures = new Map<User['role'], {count: number; expires: number}>()
  const sessions = new Map<string, {user: User; expires: number}>()
  const cookie = (value: string, seconds: number) =>
    'sid=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + seconds + (secure ? '; Secure' : '')

  return async function api(req: Request) {
    const path = new URL(req.url).pathname
    const token = req.headers.get('cookie')?.match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1] ?? ''
    const fail = (status: number) => new Response(null, { status })
    const reply = (user: User, sid?: string) => {
      const headers = new Headers({'Cache-Control':'no-store'})
      if (sid) headers.set('Set-Cookie', cookie(sid, 43200))
      return Response.json(dashboard(db, user), { headers })
    }
    if (req.method === 'GET' && path === '/api/tasks') {
      const session = sessions.get(token)
      return session && session.expires > Date.now() ? reply(session.user) : fail(401)
    }
    if (req.method !== 'POST' || req.headers.get('content-type') !== 'application/json') return fail(400)
    const data = await req.json().catch(() => null)
    if (!data || typeof data !== 'object') return fail(400)
    if (path === '/api/logout') {
      sessions.delete(token)
      return new Response(null, { status: 204, headers: {'Set-Cookie': cookie('',0)} })
    }
    if (path === '/api/login') {
      const { role, password } = data
      if ((role !== 'parent' && role !== 'child') || typeof password !== 'string') return fail(401)
      const account: User['role'] = role
      const last = failures.get(account)
      const count = last && last.expires > Date.now() ? last.count : 0
      if (count >= 5) return fail(429)
      if (!timingSafeEqual(hash(password), passwords[account])) {
        failures.set(account, {count: count + 1, expires: Date.now() + 300000})
        return count === 4 ? fail(429) : fail(401)
      }
      failures.delete(account)
      const user: User = { family: 'home', id: role, role }
      const sid = randomBytes(32).toString('hex')
      sessions.delete(token)
      for (const [key, session] of sessions) if (session.expires <= Date.now()) sessions.delete(key)
      sessions.set(sid, {user, expires: Date.now() + 43200000})
      return reply(user, sid)
    }
    const session = sessions.get(token)
    if (!session || session.expires <= Date.now()) return fail(401)
    if (path === '/api/materials') {
      const status = saveMaterial(db, session.user, data)
      return status === 200 ? reply(session.user) : fail(status)
    }
    if (path === '/api/plans') {
      const status = registerPlan(db, session.user, data)
      return status === 200 ? reply(session.user) : fail(status)
    }
    if (path !== '/api/tasks') return fail(404)
    const { id, version, action } = data
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(version) || typeof action !== 'string') return fail(400)
    const status = change(db, session.user, id, version, action)
    return status === 200 ? reply(session.user) : fail(status)
  }
}
