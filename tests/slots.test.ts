import test from 'node:test'
import assert from 'node:assert/strict'
import {clock,currentTasks,slotAt} from '../src/shared/slots.ts'
import {dashboard,openStudy} from '../src/server/study.ts'
import {schedule} from '../src/server/schedules.ts'
import {family} from './fixture.ts'

test('한국 시간 경계, 동시 과제와 반복 일정 시간 변경',t=>{
  const db=openStudy(':memory:')
  t.after(()=>db.close())
  family(db)
  const parent={id:'parent',role:'parent',family:'home'} as const
  const day='2026-12-22'
  const plan={start:day,end:'2026-12-23',weekdays:[2,3],titles:['독서','연산'],first:23,last:25,points:10}
  const save=(data:object)=>schedule(db,parent,'child',{...plan,...data})
  for(const first of [-1,2.5,25,48]) assert.equal(save({first}),400)
  assert.equal(save({last:49}),400)
  assert.equal(save({}),200)
  const tasks=dashboard(db,parent).tasks
  assert.equal(slotAt(Date.parse('2026-12-21T15:00:00Z')),0)
  assert.equal(clock(48),'24:00')
  assert.equal(currentTasks(tasks,day,22).length,0)
  const active=currentTasks(tasks,day,23)
  assert.equal(active.length,2)
  assert.equal(currentTasks(tasks,day,25).length,0)
  const original=active[0]
  assert.equal(save({titles:[original.title],future:true,editId:original.id,first:47,last:48,
    versions:tasks.filter(t=>t.series===original.series).map(t=>[t.id,t.version])}),200)
  assert.equal(currentTasks(dashboard(db,parent).tasks,'2026-12-23',47).length,1)
})
