import { sevenDays } from './calendar.ts'
import type {Task,Dashboard} from './model.ts'

export function repeatDays(start:string, end:string, weekdays:number[]) {
  if (!sevenDays(start).length || !sevenDays(end).length || start > end ||
      !weekdays.length || weekdays.length > 7 ||
      weekdays.some(n => !Number.isInteger(n) || n<0 || n>6)) return []
  const count = (Date.parse(end)-Date.parse(start))/86400000+1
  if (count>366) return []
  const dates:string[]=[]
  const date = new Date(start)
  for(let i=0;i<count;i++){
    if(weekdays.includes(date.getUTCDay())) dates.push(date.toISOString().slice(0,10))
    date.setUTCDate(date.getUTCDate()+1)
  }
  return dates
}

export function affected(tasks:Task[], original:Task, future:boolean) {
  if (!future || !original.series) return [original]
  return tasks.filter(t=>t.series===original.series && t.day>=original.day && t.state==='ready')
}

export function duplicateDays(tasks:Pick<Task,'day'|'title'>[], titles:string[], days:string[]) {
  const seen = new Set(tasks.map(t=>t.day+'|'+t.title))
  const conflicts:string[]=[]
  for (const title of titles) for(const day of days) {
    const key=day+'|'+title
    if (seen.has(key)) conflicts.push(day+' · '+title)
    seen.add(key)
  }
  return conflicts
}

export function availableDays(view:Dashboard, original:Task, days:string[]) {
  const protectedDays=new Set([...view.tasks.filter(t=>t.state!=='ready'),...view.deleted]
    .filter(t=>t.series===original.series).map(t=>t.day))
  return days.filter(d=>!protectedDays.has(d))
}
