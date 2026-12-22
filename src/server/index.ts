import { mkdirSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { openStudy } from './study.ts'
import { createApp } from './app.ts'

mkdirSync('data', { recursive: true })
const db = openStudy('data/study.sqlite')
const local = process.env.LOCAL_HTTP === '1'
const app = createApp(db, process.env.ADMIN_PASSWORD, !local)
serve({ fetch: app.fetch, port: 3000, hostname: local ? '127.0.0.1' : '0.0.0.0' })
