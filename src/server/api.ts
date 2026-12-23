import { fetchLesson, isEpiUrl } from './epi.ts'
import { rewardAction } from './rewards.ts'
import { schedule } from './schedules.ts'
import { accounts, initialize, manage, matches, updatePassword } from './accounts.ts'
import { saveMaterial } from './materials.ts'
import { registerPlan } from './plans.ts'
import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { User } from '../shared/model.ts'
import { change, dashboard } from './study.ts'

export function createApi(db: DatabaseSync, admin?: string, secure = true) {
  initialize(db,admin)
  let importing=false
  const clearFailures=db.prepare('DELETE FROM login_failures WHERE account=?')
  const failureState=db.prepare('SELECT failures,locked_until FROM login_failures WHERE account=?')
  const recordFailure=db.prepare('INSERT OR REPLACE INTO login_failures(account,failures,locked_until) VALUES(?,?,?)')
  const sessions = new Map<string, {user: User; expires: number}>()
  const cookie = (value: string, seconds: number) =>
    'sid=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + seconds + (secure ? '; Secure' : '')

  function revoke(id:string) {
    for (const [token,session] of sessions) if (session.user.id === id) sessions.delete(token)
    clearFailures.run(id)
  }

  function authenticate(id:string, password:unknown) {
    const last=failureState.get(id)
    const until=Number(last?.locked_until ?? 0)
    if (until>Date.now()) return 429
    if (!matches(db,id,password)) {
      if (!id) return 401
      const count=until ? 1 : Number(last?.failures ?? 0)+1
      recordFailure.run(id,count,count===5 ? Date.now()+600_000 : 0)
      return count===5 ? 429 : 401
    }
    clearFailures.run(id)
    return 200
  }

  return async function api(req: Request) {
    const url = new URL(req.url)
    const path = url.pathname
    const selected = url.searchParams.get('child') ?? ''
    const token = req.headers.get('cookie')?.match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1] ?? ''
    const fail = (status: number) => new Response(null, { status })
    const locked=(id:string)=>{
      const until=Number(failureState.get(id)?.locked_until)
      return new Response(null,{status:429,headers:{
        'Retry-After':String(Math.max(1,Math.ceil((until-Date.now())/1000))),
        'Cache-Control':'no-store'
      }})
    }
    const reply = (user: User, sid?: string) => {
      const headers = new Headers({'Cache-Control':'no-store'})
      if (sid) headers.set('Set-Cookie', cookie(sid, 43200))
      return Response.json(dashboard(db, user, selected), { headers })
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
      if (typeof data.username !== 'string') return fail(401)
      const user = db.prepare('SELECT id,family,role FROM accounts WHERE username=? AND enabled=1')
        .get(data.username.trim()) as User | undefined
      const status = authenticate(user?.id ?? '',data.password)
      if (status===429 && user) return locked(user.id)
      if (!user || status !== 200) return fail(status)
      const sid = randomBytes(32).toString('hex')
      sessions.delete(token)
      for (const [key, session] of sessions) if (session.expires <= Date.now()) sessions.delete(key)
      sessions.set(sid, {user, expires: Date.now() + 43200000})
      return reply(user, sid)
    }
    const session = sessions.get(token)
    if (!session || session.expires <= Date.now()) return fail(401)
    const user = session.user
    if(path==='/api/epi') {
      if(user.role!=='parent') return fail(403)
      const {url:link,month,day}=data
      if(!isEpiUrl(link)||(month!==undefined && typeof month!=='string')||
        (day!==undefined && typeof day!=='string')) return fail(400)
      if(importing) return fail(429)
      importing=true
      try {
        const lesson=await fetchLesson(month,day)
        if(sessions.get(token)!==session) return fail(401)
        db.prepare('INSERT OR REPLACE INTO epi_sources(parent,url) VALUES(?,?)').run(user.id,link)
        return Response.json(lesson,{headers:{'Cache-Control':'no-store'}})
      } catch {
        return fail(502)
      } finally {
        importing=false
      }
    }
    if (path === '/api/password') {
      if (user.role === 'child') return fail(403)
      const auth = authenticate(user.id,data.current)
      if (auth===429) return locked(user.id)
      if (auth !== 200) return fail(auth === 401 ? 403 : auth)
      const status = updatePassword(db,user,data.password)
      if (status !== 200) return fail(status)
      revoke(user.id)
      return new Response(null,{status:204,headers:{'Set-Cookie':cookie('',0)}})
    }
    if (path === '/api/accounts') {
      const status = manage(db,user,data)
      if (status !== 200) return fail(status)
      if (data.action !== 'create') revoke(data.id)
      return reply(user)
    }
    if (user.role === 'admin') return fail(403)
    if (path === '/api/rewards') {
      const status=rewardAction(db,user,user.role==='child'?user.id:selected,data)
      return status===200 ? reply(user) : fail(status)
    }
    if (path === '/api/materials') {
      const status = saveMaterial(db, session.user, data)
      return status === 200 ? reply(session.user) : fail(status)
    }
    if (path === '/api/plans' || path === '/api/schedules') {
      const children = accounts(db,user).filter(a => a.role === 'child')
      const target = children.find(a => a.id === (selected || children[0]?.id))
      if (!target || !target.enabled) return fail(403)
      const status = path === '/api/schedules' ? schedule(db,user,target.id,data) : registerPlan(db,user,data,target.id)
      return status === 200 ? reply(session.user) : fail(status)
    }
    if (path !== '/api/tasks') return fail(404)
    const { id, version, action } = data
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(version) || typeof action !== 'string') return fail(400)
    const status = change(db, session.user, id, version, action)
    return status === 200 ? reply(session.user) : fail(status)
  }
}
