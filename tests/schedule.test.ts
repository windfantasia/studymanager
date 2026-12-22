import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {family} from './fixture.ts'
import {openStudy,dashboard} from '../src/server/study.ts'
import {schedule} from '../src/server/schedules.ts'

test('반복 과제 일괄 등록, 단건 및 이후 수정, 승인 보존과 재시작',t=>{
  const dir=mkdtempSync(join(tmpdir(),'study-'))
  const path=join(dir,'test.db')
  let db=openStudy(path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  family(db)
  const parent={id:'parent',family:'home',role:'parent'} as const
  const save=(data:Record<string,unknown>)=>schedule(db,parent,'child',data)
  const view=()=>dashboard(db,parent,'child')
  const plan={titles:['단어','독서'],points:10,start:'2026-12-21',end:'2026-12-27',weekdays:[1,2,3,4,5]}
  assert.equal(save({...plan,end:'2026-12-20'}),400)
  assert.equal(save(plan),200)
  assert.equal(save(plan),409)
  db.close()
  db=openStudy(path)
  assert.equal(view().tasks.length,11)
  const tasks=view().tasks.filter(t=>t.title==='단어')
  const first=tasks[0]
  const one={editId:first.id,versions:[[first.id,0]],titles:['쓰기'],days:['2026-12-20'],points:20}
  assert.equal(save(one),200)
  assert.equal(save(one),409)
  db.prepare("UPDATE tasks SET state='done' WHERE id=?").run(tasks[2].id)
  db.prepare('INSERT INTO credits VALUES(?,10,0)').run(tasks[2].id)
  assert.equal(save({...plan,titles:['단어'],future:true,editId:tasks[1].id,
    versions:[1,3,4].map(i=>[tasks[i].id,0]),start:tasks[1].day,end:tasks[3].day,points:30}),200)
  assert.deepEqual(view().tasks.filter(t=>t.title==='단어').map(t=>t.points),[30,10,30])
  assert.equal(view().balance,10)
})
