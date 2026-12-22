import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {family} from './fixture.ts'
import {change,dashboard,openStudy} from '../src/server/study.ts'
import {rewardAction} from '../src/server/rewards.ts'

test('메모 권한, 보상 중복 차감 방지, 잔액 부족과 적립 취소, 재시작',t=>{
  const dir=mkdtempSync(join(tmpdir(),'rewards-'))
  const path=join(dir,'db')
  let db=openStudy(path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  family(db)
  const child={family:'home',role:'child',id:'child'} as const
  const parent={family:'home',role:'parent',id:'parent'} as const
  const view=()=>dashboard(db,parent,'child')
  const note={action:'note',id:1,body:'분수'}
  assert.equal(rewardAction(db,parent,'child',note),403)
  assert.equal(rewardAction(db,{...child,id:'other'},'child',note),409)
  assert.equal(rewardAction(db,child,'child',note),200)
  assert.equal(view().tasks[0].note,'분수')
  const create={action:'create',name:'간식',price:7}
  assert.equal(rewardAction(db,child,'child',create),403)
  assert.equal(rewardAction(db,parent,'child',create),200)
  assert.equal(rewardAction(db,parent,'child',{...create,name:'게임'}),200)
  const ask={action:'ask',id:1}
  assert.equal(rewardAction(db,child,'child',ask),422)
  assert.equal(change(db,child,1,0,'start'),200)
  assert.equal(change(db,child,1,1,'submit'),200)
  assert.equal(change(db,parent,1,2,'approve'),200)
  assert.equal(rewardAction(db,child,'child',note),409)
  assert.equal(change(db,parent,1,3,'delete'),200)
  assert.equal(view().balance,0)
  db.close()
  db=openStudy(path)
  assert.equal(view().balance,0)
  assert.equal(change(db,parent,1,4,'restore'),200)
  assert.equal(rewardAction(db,child,'child',ask),200)
  assert.equal(rewardAction(db,child,'child',ask),409)
  assert.equal(rewardAction(db,child,'child',{...ask,id:2}),200)
  const accept={action:'accept',id:1}
  assert.equal(rewardAction(db,child,'child',accept),403)
  assert.equal(rewardAction(db,parent,'child',accept),200)
  assert.equal(rewardAction(db,parent,'child',accept),409)
  assert.equal(rewardAction(db,parent,'child',{...accept,id:2}),422)
  assert.equal(rewardAction(db,parent,'child',{action:'reject',id:2}),200)
  assert.equal(change(db,parent,1,5,'delete'),422)
  assert.equal(view().balance,3)
  assert.deepEqual(view().ledger.map(l=>l.amount),[-7,10,-10,10])
  assert.equal(dashboard(db,{...child,id:'other'}).ledger.length,0)
})

test('기존 승인과 휴지통을 한 번만 이전하고 영구 삭제 시 해당 기록만 제거',t=>{
  const dir=mkdtempSync(join(tmpdir(),'legacy-'))
  const path=join(dir,'db')
  let db=openStudy(path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true})})
  family(db)
  const parent={family:'home',role:'parent',id:'parent'} as const
  db.exec(`DROP TRIGGER record_credit;
    DROP TABLE ledger;
    DROP TABLE upgrades;
    UPDATE tasks SET state='done';
    INSERT INTO credits VALUES(1,10,1);
    INSERT INTO deleted_tasks VALUES(1,'parent',2);`)
  db.close()
  db=openStudy(path)
  assert.deepEqual(dashboard(db,parent).ledger.map(l=>l.amount),[-10,10])
  assert.equal(change(db,parent,1,0,'purge'),200)
  assert.equal(dashboard(db,parent).ledger.length,0)
})
