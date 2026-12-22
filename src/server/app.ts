import type { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { createApi } from './api.ts'

export function createApp(db: DatabaseSync, parent?: string, child?: string, secure = true) {
  const api = createApi(db, parent, child, secure)
  const app = new Hono()
  app.all('/api/*', c => api(c.req.raw))
  app.use('*', serveStatic({ root: './dist' }))
  return app
}
