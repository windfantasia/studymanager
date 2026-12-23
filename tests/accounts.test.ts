import test from 'node:test'
import assert from 'node:assert/strict'
import { createApi } from '../src/server/api.ts'
import { openStudy, seed } from '../src/server/study.ts'

test('관리자만 초기 생성, 부모 권한 제한, 기록 연결과 자격 변경 후 세션 폐기',async t=>{
  const db=openStudy(':memory:')
  t.after(()=>db.close())
  seed(db)
  let api=createApi(db,'test-admin')
  const req=(path:string,cookie='',body?:object)=>api(new Request('https://study/api/'+path,{
    method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)
  }))
  const login=async(username:string,password:string)=>{
    const res=await req('login','',{username,password,role:'admin'})
    assert.equal(res.status,200)
    return res.headers.get('set-cookie')!.split(';')[0]
  }
  const admin=await login('admin','test-admin')
  assert.equal(db.prepare('SELECT count(*) n FROM accounts').get()!.n,1)
  const add={action:'create',username:'mom',role:'parent',password:'parent-test',name:'부모'}
  assert.equal((await req('accounts',admin,add)).status,200)
  const parent=await login('mom','parent-test')
  assert.equal((await req('accounts',parent,{...add,username:'dad'})).status,403)
  assert.equal((await req('accounts',parent,{...add,role:'admin'})).status,403)
  assert.deepEqual((await (await req('tasks',parent)).json()).tasks,[])
  const kid={...add,role:'child',username:'kid',name:'자녀',password:'0123'}
  assert.equal((await req('accounts',parent,{...kid,legacy:true})).status,200)
  assert.equal((await req('accounts',parent,{...kid,username:'kid2',legacy:true})).status,409)
  const child=await login('kid','0123')
  const view=await (await req('tasks',child)).json()
  assert.equal(view.tasks.length,1)
  assert.equal(view.role,'child')
  assert.equal((await req('password',child,{current:'0123',password:'9876'})).status,403)
  assert.deepEqual(view.accounts,[])
  assert.equal((await req('accounts',child,add)).status,403)
  assert.equal((await req('accounts',parent,{id:'admin',action:'reset',password:'fake-pass'})).status,403)
  assert.equal((await req('accounts',parent,{id:'child',action:'reset',password:'4567'})).status,200)
  assert.equal((await req('tasks',child)).status,401)
  const second=await login('kid','4567')
  assert.equal((await req('accounts',parent,{id:'child',action:'disable'})).status,200)
  assert.equal((await req('tasks',second)).status,401)
  assert.equal((await req('login','',{username:'kid',password:'4567'})).status,401)
  assert.equal((await req('password',admin,{current:'test-admin',password:'changed-test'})).status,204)
  assert.equal((await req('tasks',admin)).status,401)
  api=createApi(db,'test-admin')
  assert.equal((await req('login','',{username:'admin',password:'test-admin'})).status,401)
  await login('admin','changed-test')
})

test('5회 연속 실패 시 재시작 후에도 10분간 잠기며 추가 시도로 연장되지 않는다',async t=>{
  const db=openStudy(':memory:')
  t.after(()=>db.close())
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,0,1)})
  let api=createApi(db,'test-admin')
  const login=(password:string)=>api(new Request('https://study/api/login',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:'ADMIN',password})
  }))
  assert.equal((await login('wrong')).status,401)
  assert.equal((await login('test-admin')).status,200)
  for(let i=0;i<4;i++) assert.equal((await login('wrong')).status,401)
  const blocked=await login('wrong')
  assert.equal(blocked.status,429)
  assert.equal(blocked.headers.get('Retry-After'),'600')
  api=createApi(db)
  t.mock.timers.tick(599999)
  const last=await login('test-admin')
  assert.equal(last.status,429)
  assert.equal(last.headers.get('Retry-After'),'1')
  t.mock.timers.tick(1)
  assert.equal((await login('test-admin')).status,200)
})
