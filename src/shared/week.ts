import { sevenDays } from './calendar.ts'
import type { Task } from './model.ts'

export function weekOf(day: string, shift = 0) {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7 + 7 * shift)
  return sevenDays(date.toISOString().slice(0, 10))
}

export function summarize(tasks: Task[], now: number) {
  const done = tasks.filter(t => t.state === 'done')
  return {
    done: done.length,
    percent: tasks.length ? Math.round(100 * done.length / tasks.length) : 0,
    points: done.reduce((sum, t) => sum + t.points, 0),
    minutes: Math.floor(tasks.reduce((sum,t) =>
      sum + t.elapsed + (t.started === null ? 0 : Math.max(0, now - t.started)), 0) / 60000)
  }
}
