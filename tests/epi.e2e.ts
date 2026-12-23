import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {serve} from '@hono/node-server'
import {family} from './fixture.ts'
import {openStudy} from '../src/server/study.ts'
import {createApp} from '../src/server/app.ts'
import {epiUrl} from '../src/server/epi.ts'

// Explicit opt-in: reads the public class page, writes to an in-memory test family only.
test('에피영어 실페이지 미리보기, 등록, URL 보존과 중복 표시',{skip:!process.env.EPI_LIVE},async t=>{
  const db=openStudy(':memory:')
  family(db)
  const app=createApp(db,undefined,false)
  const server=serve({fetch:app.fetch,hostname:'127.0.0.1',port:0})
  t.after(()=>{server.close();db.close()})
  const browser=await chromium.launch()
  t.after(()=>browser.close())
  const addr=server.address()
  assert.ok(addr&&typeof addr!=='string')
  const page=await browser.newPage({viewport:{width:375,height:812}})
  await page.goto('http://127.0.0.1:'+addr.port)
  await page.getByLabel('아이디',{exact:true}).fill('parent')
  await page.getByLabel('비밀번호',{exact:true}).fill('parent-test')
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('로그인')
  const open=()=>click('에피영어숙제가져오기')
  await open()
  const url=page.getByLabel('노션 공유 주소')
  await url.fill(epiUrl+'?source=copy_link')
  const load=async()=>{
    const response=page.waitForResponse(res=>res.url().endsWith('/api/epi'),{timeout:65000})
    await click('가져오기')
    assert.equal((await response).status(),200)
    await page.locator('.epiItem').first().waitFor()
  }
  await load()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const n=await page.locator('.epiItem input:checked').count()
  assert.ok(n>0)
  await click(n+'개 과제 등록')
  await page.getByRole('dialog').waitFor({state:'hidden'})
  await page.reload()
  await open()
  assert.equal(await url.inputValue(),epiUrl+'?source=copy_link')
  await load()
  assert.equal(await page.locator('.epiItem input:disabled').count(),n)
})
