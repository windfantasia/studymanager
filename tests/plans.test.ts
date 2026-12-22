import { family } from './fixture.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createApi } from '../src/server/api.ts'
import { openStudy } from '../src/server/study.ts'
import { registerPlan } from '../src/server/plans.ts'

const plan = { title: '영어 단어 10개 쓰기', points: 15, days: ['2027-01-03', '2026-12-28'] }
const parent = { id: 'parent', family: 'home', role: 'parent' } as const

test('부모만 주간 계획을 등록하고 자녀는 날짜 순으로 과제를 받는다', async t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  family(db,'parent-pass','child-pass')
  const api = createApi(db)
  const request = (path: string, cookie: string, data?: object) =>
    api(new Request('https://study/api/' + path, {
      method: data ? 'POST' : 'GET', body: JSON.stringify(data),
      headers: {cookie, 'Content-Type': 'application/json'}
    }))
  const login = async (role: string) => (await request('login', '', {username:role, password:role+'-pass'}))
    .headers.get('set-cookie')!.split(';')[0]
  const child = await login('child')
  const adult = await login('parent')
  assert.equal((await request('plans', '', plan)).status, 401)
  assert.equal((await request('plans', child, {...plan, role:'parent'})).status, 403)
  assert.equal((await request('plans', adult, {...plan, child:'other'})).status, 200)
  assert.equal((await request('plans', adult, {...plan, days:[...plan.days].reverse()})).status, 409)
  const result = await (await request('tasks', child)).json()
  assert.deepEqual(result.tasks.filter((t: {title:string}) => t.title === plan.title).map((task: {day:string}) => task.day), ['2026-12-28','2027-01-03'])
  assert.equal(result.tasks.find((t: {title:string}) => t.title === plan.title).points, 15)
  assert.equal(result.balance, 0)
})

test('빈 제목, 잘못된 포인트와 날짜, 7일을 넘는 일정은 저장하지 않는다', t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  for (const invalid of [{title:' '}, {points:0}, {points:1.5}, {days:[]}, {days:['2026-02-29']},
    {days:['2027-01-01','2027-01-01']}, {days:['2026-12-28','2027-01-04']}]) {
    assert.equal(registerPlan(db, parent, {...plan, ...invalid}), 400)
  }
  assert.equal(db.prepare('SELECT count(*) n FROM tasks').get()!.n, 0)
})

test('둘째 날짜 저장 실패 시 주간 계획 전체를 취소한다', t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  db.exec(`CREATE TRIGGER fail_task BEFORE INSERT ON tasks WHEN NEW.day='2027-01-03'
    BEGIN SELECT RAISE(ABORT,'write failed'); END`)
  assert.throws(() => registerPlan(db, parent, plan), /write failed/)
  for (const table of ['study_plans','tasks','plan_tasks']) {
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get()!.n, 0)
  }
})

test('휴지통의 과제만 부모가 완전 삭제하며 나머지 일정과 교재를 보존한다', async t => {
  const {change,dashboard}=await import('../src/server/study.ts')
  const db=openStudy(':memory:')
  t.after(()=>db.close())
  const child={...parent,role:'child',id:'child'} as const
  db.exec("INSERT INTO materials(family,subject,book) VALUES('home','영어','교재')")
  const input={...plan,materialId:1}
  assert.equal(registerPlan(db,parent,input),200)
  assert.equal(change(db,parent,2,0,'purge'),409)
  change(db,child,2,0,'start')
  change(db,child,2,1,'submit')
  change(db,parent,2,2,'approve')
  change(db,parent,2,3,'delete')
  assert.equal(change(db,child,2,4,'purge'),403)
  assert.equal(change(db,{...parent,family:'other'},2,4,'purge'),404)
  assert.equal(change(db,parent,2,3,'purge'),409)
  assert.equal(change(db,parent,2,4,'purge'),200)
  assert.equal(change(db,parent,2,4,'restore'),404)
  for (const table of ['sessions','credits','approvals','deleted_tasks','plan_tasks']) {
    assert.equal(db.prepare('SELECT 1 FROM '+table+' WHERE task=2').get(),undefined)
  }
  const remaining=dashboard(db,child).tasks
  assert.equal(remaining.length,1)
  assert.equal(remaining[0].book,'교재')
  change(db,parent,1,0,'delete')
  assert.equal(change(db,parent,1,1,'purge'),200)
  assert.equal(registerPlan(db,parent,input),200)
  assert.ok(dashboard(db,child).tasks.every(t=>t.id>2))
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
})
