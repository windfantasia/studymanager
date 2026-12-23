import test from 'node:test'
import assert from 'node:assert/strict'
import {family} from './fixture.ts'
import {openStudy} from '../src/server/study.ts'
process.env.EPI_PAGE_ID='a'.repeat(32)
const {createApp}=await import("../src/server/app.ts")
const {epiUrl,isEpiUrl,lessonDate,parseLesson}=await import('../src/server/epi.ts')

test('에피영어 공유 주소, 월 경계와 공지를 구분한다',()=>{
  assert.ok(isEpiUrl(epiUrl+'?source=copy_link'))
  assert.ok(!isEpiUrl(epiUrl.replace('app.notion.com','app.notion.com.example.org')))
  assert.equal(lessonDate('2026','3/4_ 11회차'),'2026-03-04')
  assert.equal(lessonDate('2026','2/30'),'')
  assert.deepEqual(parseLesson(['<검사일 변경>','2000 Words','단어','단어','팝송','해석','1번 -12번']),
    {notices:['<검사일 변경>'],titles:['2000 Words · 단어','팝송 · 해석 1번 -12번']})
})

test('자녀 접근 차단, 같은 수업일 재등록 방지, 다른 수업일 허용',async t=>{
  const db=openStudy(':memory:')
  t.after(()=>db.close())
  family(db)
  const app=createApp(db)
  let cookie=''
  const post=(path:string,data:object)=>app.request('/api/'+path,{method:'POST',
    headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
  for(const username of ['child','parent']){
    const res=await post('login',{username,password:username+'-test'})
    cookie=res.headers.get('set-cookie')!.split(';')[0]
    assert.equal((await post('epi',{url:'https://example.org'})).status,username==='child'?403:400)
  }
  const plan={titles:['AR 녹음'],points:10,days:['2026-12-22'],epiLesson:'2026-12-21'}
  assert.equal((await post('schedules',plan)).status,200)
  const moved={...plan,days:['2026-12-24']}
  assert.equal((await post('schedules',moved)).status,409)
  assert.equal((await post('schedules',{...plan,titles:['오답']})).status,200)
  assert.equal((await post('schedules',{...moved,epiLesson:'2026-12-23'})).status,200)
  assert.equal(db.prepare('SELECT count(*) n FROM epi_tasks').get()?.n,3)
})
