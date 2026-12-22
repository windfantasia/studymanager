import { family } from './fixture.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openStudy, seed } from '../src/server/study.ts'
import { createApp } from '../src/server/app.ts'

test('Hono 라우팅과 보안 쿠키, 비공개 경로 보호', async t => {
  const db = openStudy(':memory:')
  t.after(() => db.close())
  seed(db)
  family(db)
  const app = createApp(db)
  const login = await app.request('/api/login', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({username:'child',password:'child-test'})
  })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie')!
  for (const flag of ['Secure','HttpOnly','SameSite=Strict']) assert.ok(cookie.includes(flag))
  const headers = { cookie: cookie.split(';')[0] }
  const result = await app.request('/api/tasks', { headers })
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.equal((await result.json()).tasks.length, 1)
  assert.equal((await app.request('/api/tasks')).status, 401)
  for (const path of ['/.env','/data/study.sqlite','/src/server/index.ts']) {
    assert.equal((await app.request(path)).status, 404)
  }
})
