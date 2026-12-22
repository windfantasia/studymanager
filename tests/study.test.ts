import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStudy, seed, change, dashboard } from '../src/server/study.ts'
import { createApi } from '../src/server/api.ts'

const child = { id:'child', family:'home', role:'child' } as const
const parent = { ...child, id:'parent', role:'parent' } as const

test('권한 검사, 재학습 시간 누적, 서울 기준일, 재시작 후 실적 보존', t => {
  const dir = mkdtempSync(join(tmpdir(), 'study-'))
  const path = join(dir, 'db')
  let db = openStudy(path)
  t.after(() => { db.close(); rmSync(dir, {recursive:true}) })
  seed(db, Date.parse('2026-12-21T15:01:00Z'))
  assert.equal(dashboard(db,child).tasks[0].day,'2026-12-22')
  for (const stranger of [{...child,id:'other'}, {...parent,family:'other'}]) {
    assert.deepEqual(dashboard(db,stranger).tasks,[])
    assert.equal(change(db,stranger,1,0,stranger.role === 'parent' ? 'approve':'start'),404)
  }
  assert.equal(change(db,child,1,0,'start',1000),200)
  assert.equal(change(db,child,1,1,'submit',3000),200)
  assert.equal(change(db,parent,1,2,'retry'),200)
  assert.equal(change(db,child,1,3,'start',4000),200)
  assert.equal(change(db,child,1,4,'submit',9000),200)
  assert.equal(change(db,parent,1,2,'approve'),409)
  assert.equal(change(db,parent,1,5,'approve'),200)
  db.close()
  db = openStudy(path)
  seed(db)
  const view = dashboard(db,child)
  assert.equal(view.tasks.length,1)
  assert.equal(view.tasks[0].elapsed,7000)
  assert.equal(view.balance,10)
})

test('두 세션에서 완료 요청, 권한 위조 차단, 중복 지급 차단, 로그아웃', async t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  seed(db)
  const api = createApi(db,'parent-test','child-test')
  const call = (path:string,cookie='',body?:object) => api(new Request('https://study/api/'+path,{
    method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)
  }))
  const login = async (role:string) => (await call('login','',{role,password:role+'-test'}))
    .headers.get('set-cookie')!.split(';')[0]
  assert.equal((await call('tasks')).status,401)
  assert.equal((await call('login','',{role:'parent',password:'child-test'})).status,401)
  const c = await login('child'), p = await login('parent')
  const send = async (cookie:string,action:string,version:number) =>
    (await call('tasks',cookie,{id:1,version,action,role:'parent'})).status
  assert.equal(await send(c,'start',0),200)
  assert.equal(await send(c,'submit',1),200)
  assert.equal(await send(c,'submit',1),409)
  assert.equal(await send(c,'approve',2),403)
  assert.equal((await (await call('tasks',p)).json()).tasks[0].state,'pending')
  assert.deepEqual(await Promise.all([send(p,'approve',2),send(p,'approve',2)]),[200,409])
  assert.equal((await (await call('tasks',c)).json()).balance,10)
  await call('logout',p,{})
  assert.equal((await call('tasks',p)).status,401)
})

test('포인트 기록 실패 시 승인 이력과 과제 상태를 함께 롤백', t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  seed(db)
  change(db, child, 1, 0, 'start')
  change(db, child, 1, 1, 'submit')
  db.exec(`CREATE TRIGGER fail_credit BEFORE INSERT ON credits
    BEGIN SELECT RAISE(ABORT, 'credit error'); END`)
  assert.throws(() => change(db, parent, 1, 2, 'approve'), /credit error/)
  assert.equal(dashboard(db, child).tasks[0].state, 'pending')
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()!.n, 0)
  db.exec('DROP TRIGGER fail_credit')
  assert.equal(change(db, parent, 1, 2, 'approve'), 200)
})

test('자녀만 네 자리 PIN을 허용하고 연속 실패 제한은 계정별로 적용한다', async t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  assert.throws(() => createApi(db, '4321', 'child-test'))
  assert.throws(() => createApi(db, 'parent-test', 'ab12'))
  const api = createApi(db, 'parent-test', '0123')
  const login = async (role:string, password:string) => (await api(new Request('https://study/api/login', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({role,password})
  }))).status
  assert.equal(await login('child','0123'),200)
  for (let n = 0; n < 4; n++) assert.equal(await login('child','0000'),401)
  assert.equal(await login('child','0000'),429)
  assert.equal(await login('child','0123'),429)
  assert.equal(await login('parent','parent-test'),200)
})

test('부모만 과제를 삭제하고 복원하며 지급 내역은 중복되지 않는다', t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  seed(db)
  assert.equal(change(db,child,1,0,'delete'),403)
  assert.equal(change(db,{...parent,family:'other'},1,0,'delete'),404)
  assert.equal(change(db,child,1,0,'start',1000),200)
  assert.equal(change(db,parent,1,0,'delete'),409)
  assert.equal(change(db,parent,1,1,'delete',6000),200)
  seed(db)
  assert.deepEqual(dashboard(db,child).tasks,[])
  assert.deepEqual(dashboard(db,child).deleted,[])
  assert.equal(dashboard(db,parent).deleted.length,1)
  assert.equal(change(db,child,1,2,'start'),409)
  assert.equal(change(db,child,1,2,'restore'),403)
  assert.equal(change(db,parent,1,2,'restore'),200)
  assert.equal(dashboard(db,child).tasks[0].elapsed,5000)
  assert.equal(change(db,child,1,3,'start'),200)
  assert.equal(change(db,child,1,4,'submit'),200)
  assert.equal(change(db,parent,1,5,'approve'),200)
  assert.equal(change(db,parent,1,6,'delete'),200)
  assert.equal(dashboard(db,child).balance,0)
  assert.equal(change(db,parent,1,7,'restore'),200)
  assert.equal(change(db,parent,1,8,'restore'),409)
  assert.equal(dashboard(db,child).balance,10)
  assert.equal(db.prepare('SELECT count(*) n FROM credits').get()!.n,1)
})
