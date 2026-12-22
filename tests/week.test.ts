import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboard, openStudy } from '../src/server/study.ts'
import { registerPlan } from '../src/server/plans.ts'
import { saveMaterial } from '../src/server/materials.ts'
import { summarize, weekOf } from '../src/shared/week.ts'

const parent = { role:'parent', family:'home', id:'parent' } as const
const child = { role:'child', family:'home', id:'child' } as const

test('다른 가족과 자녀는 교재를 관리할 수 없고 숨긴 교재의 과제는 보존된다', t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  const material = {subject:'수학',book:'연산'}
  const other = {...parent, family:'other'}
  assert.equal(saveMaterial(db,child,material),403)
  assert.equal(saveMaterial(db,parent,material),200)
  assert.equal(saveMaterial(db,parent,material),409)
  const id = dashboard(db,parent).materials[0].id
  const plan = {title:'두 쪽', days:['2026-12-22'], points:20, materialId:id}
  assert.deepEqual(dashboard(db,other).materials,[])
  assert.equal(registerPlan(db,other,plan),400)
  assert.equal(registerPlan(db,parent,plan),200)
  assert.equal(saveMaterial(db,other,{action:'archive',id}),404)
  assert.equal(saveMaterial(db,parent,{action:'archive',id}),200)
  assert.deepEqual(dashboard(db,parent).materials,[])
  assert.equal(dashboard(db,child).tasks[0].book,'연산')
  assert.equal(registerPlan(db,parent,{...plan,title:'추가'}),400)
  assert.equal(saveMaterial(db,parent,material),200)
  assert.equal(dashboard(db,parent).materials[0].id,id)
})

test('연말 주간 경계와 진행 중인 시간, 승인된 포인트만 집계한다', () => {
  assert.equal(weekOf('2027-01-03')[0],'2026-12-28')
  assert.equal(weekOf('2027-01-03',1)[0],'2027-01-04')
  assert.equal(summarize([],0).percent,0)
  const task = { id:1, title:'연산', day:'2027-01-01', points:10, version:1,
    book:null, subject:null, elapsed:60000, started:null }
  assert.deepEqual(summarize([{...task,state:'done'}, {...task,state:'active',started:1000}],61000),
    {minutes:3,points:10,percent:50,done:1})
})
