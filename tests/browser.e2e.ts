import test from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '@hono/node-server'
import { chromium, type Page } from 'playwright'
import { createApp } from '../src/server/app.ts'
import { openStudy, seed } from '../src/server/study.ts'

test('자녀와 부모가 별도 브라우저 세션에서 학습을 완료한다', { timeout: 90000 }, async t => {
  const db = openStudy(':memory:')
  seed(db)
  const app = createApp(db, 'parent-test', 'child-test', false)
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 })
  t.after(() => { server.close(); db.close() })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.once('listening', resolve)
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined})
  t.after(() => browser.close())
  const errors: string[] = []
  const click = (page: Page, name: string) =>
    page.getByRole('button', {name, exact:true}).click()

  async function login(role: 'parent' | 'child', width: number) {
    const page = await browser.newPage({viewport:{width,height:900}, hasTouch:true})
    page.setDefaultTimeout(16000)
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(url)
    await click(page, role === 'parent' ? '부모' : '자녀')
    await page.getByLabel('비밀번호').fill(role + '-test')
    await click(page, '로그인')
    await page.getByText('시작 전').waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    return page
  }

  const child = await login('child', 820)
  const parent = await login('parent', 375)
  const activeFilter = (page: Page) => page.locator('.filters [aria-pressed=true]').innerText()
  assert.equal(await activeFilter(child), '미완료')
  assert.equal(await activeFilter(parent), '전체')
  for (const width of [320,375,744,768,820,1024,1280,1440]) {
    await child.setViewportSize({width, height:1000})
    const layout = await child.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      sideBySide: document.querySelector('aside')!.getBoundingClientRect().right <
        document.querySelector('.taskList')!.getBoundingClientRect().left
    }))
    assert.deepEqual(layout, {overflow:false, sideBySide:width >= 744}, String(width))
  }
  await child.setViewportSize({width:820, height:1000})
  const rates = (page: Page) => page.locator('.achievement strong').allTextContents()
  assert.deepEqual(await rates(child), ['0%', '0%'])
  await click(child, '완료됨')
  assert.deepEqual(await rates(child), ['0%', '0%'])
  await child.getByText('조건에 맞는 과제가 없습니다.').waitFor()
  await click(child, '전체')
  await click(child, '공부 시작')
  await child.getByText('공부 중').waitFor()
  assert.equal(await activeFilter(child), '전체')
  await child.reload()
  assert.equal(await activeFilter(child), '미완료')
  await click(child, '완료 요청')
  await child.getByText('승인 대기', {exact:true}).waitFor()
  assert.equal(await child.getByText('승인하기').count(), 0)
  await click(parent, '재학습 요청')
  await click(child, '다시 시작')
  await click(child, '완료 요청')
  await child.getByText('승인 대기', {exact:true}).waitFor()
  assert.deepEqual(await rates(child), ['0%', '0%'])
  await child.context().setOffline(true)
  await click(parent, '승인하기')
  await parent.getByText('★ 10 P').waitFor()
  await child.context().setOffline(false)
  await child.getByText('★ 10 P').waitFor()
  assert.equal(await child.locator('article').count(), 0)
  await click(child, '전체')
  assert.equal(await child.locator('article').count(), 1)
  for (const page of [parent,child]) assert.deepEqual(await rates(page), ['100%', '100%'])
  await parent.setViewportSize({width:1280,height:800})
  await parent.reload()
  await parent.getByText('1 / 1개 완료').waitFor()
  await parent.getByText('과목 · 교재 관리').click()
  await parent.getByLabel('과목명').fill('영어')
  await parent.getByLabel('교재명').fill('기초 단어')
  await click(parent, '목록에 추가')
  await parent.getByText('추가했습니다.', {exact:true}).waitFor()
  await parent.getByText('주간 학습 계획 추가').click()
  const startDate = parent.getByLabel('시작일')
  const originalDate = await startDate.inputValue()
  await startDate.fill('2027-10-31')
  // Simulate a date picker whose browser uses content-box sizing.
  await startDate.evaluate(input => { input.style.boxSizing = 'content-box' })
  for (const width of [320,375,390,430,744,768,820,1024,1280]) {
    await parent.setViewportSize({width,height:900})
    assert.ok(await startDate.evaluate(input => {
      const date = input.closest('.dateField')!.getBoundingClientRect()
      const native = input.getBoundingClientRect()
      const title = document.querySelector('input[name="title"]')!.getBoundingClientRect()
      const card = input.closest('details')!.getBoundingClientRect()
      return Math.abs(date.left-title.left) < 1 && Math.abs(date.right-title.right) < 1 &&
        native.left >= date.left && native.right <= date.right &&
        date.right < card.right && card.right <= innerWidth && input.scrollWidth <= input.clientWidth + 1
    }), '시작일 입력란 너비: ' + width)
  }
  await startDate.evaluate(input => { input.style.removeProperty('box-sizing') })
  await startDate.fill(originalDate)
  await parent.locator('select').selectOption({label:'영어 · 기초 단어'})
  await parent.getByLabel('학습 내용').fill('영어 단어 10개 쓰기')
  await parent.locator('.dates button').nth(2).click()
  await click(parent, '2개 과제 등록')
  await parent.getByText('2개 과제를 등록했습니다.').waitFor()
  await child.getByText('1 / 3개 완료').waitFor()
  assert.equal(await child.getByText('영어 단어 10개 쓰기').count(), 2)
  assert.equal(await child.getByText('주간 학습 계획 추가').count(), 0)
  assert.equal(await child.locator('article small').filter({hasText:'영어 · 기초 단어'}).count(), 2)
  await click(parent, '숨기기')
  await parent.getByText('목록에서 숨겼습니다.', {exact:false}).waitFor()
  assert.equal(await parent.locator('article small').count(), 2)
  await child.locator('[aria-current=date]').click()
  assert.equal(await child.locator('article').count(), 2)
  assert.equal((await rates(child))[0], '50%')
  await click(child, '다음 주')
  await click(child, '다음 주')
  assert.deepEqual(await rates(child), ['—','—'])
  await click(child, '이전 주')
  await click(child, '이전 주')
  assert.match(await child.locator('.week .meta').innerText(), /획득 10 P/)
  await click(child, '전체 과제')
  assert.equal(await child.locator('article').count(), 3)
  assert.equal(await child.getByRole('button',{name:'삭제'}).count(),0)
  const remove = parent.locator('article').filter({hasText:'영어 단어 10개 쓰기'}).first()
    .getByRole('button',{name:'삭제'})
  parent.once('dialog', dialog => dialog.dismiss())
  await remove.click()
  assert.equal(await parent.locator('article').count(),3)
  parent.once('dialog', dialog => dialog.accept())
  await remove.click()
  await parent.getByText('삭제한 과제 (1)').click()
  assert.equal(await parent.locator('article').count(),2)
  await click(parent,'복원')
  await parent.getByText('1 / 3개 완료').waitFor()
  assert.equal(await parent.locator('article').count(),3)
  await click(parent, '로그아웃')
  await parent.getByLabel('비밀번호').waitFor()
  assert.deepEqual(errors, [])
})
