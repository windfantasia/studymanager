import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { User } from '../shared/model.ts'
import { sevenDays } from '../shared/calendar.ts'
import { affected, availableDays, duplicateDays, repeatDays } from '../shared/schedule.ts'
import { dashboard } from './study.ts'

export function schedule(db:DatabaseSync,user:User,child:string,data:Record<string,unknown>) {
  if(user.role!=='parent') return 403
  const {titles,points,weekdays,start,end,materialId,editId,future} = data
  if(!Array.isArray(titles) || !titles.length || titles.length>30 ||
    titles.some(t=>typeof t!=='string'||!t.trim()||t.length>100) ||
    typeof points!=='number'||!Number.isSafeInteger(points)||points<1) return 400
  const {first,last}=data
  if((first!=null || last!=null) && (typeof first!=='number'||typeof last!=='number'||
    !Number.isInteger(first)||!Number.isInteger(last)||first<0||last>48||last<=first)) return 400
  const lesson=data.epiLesson
  if(lesson!==undefined && (typeof lesson!=='string'||!sevenDays(lesson).length||editId!=null||
    weekdays!==undefined||!Array.isArray(data.days)||data.days.length!==1)) return 400
  const names=titles.map(t=>t.trim())
  const planned=Array.isArray(weekdays) && typeof start==='string' && typeof end==='string'
    ? repeatDays(start,end,weekdays) : data.days
  if (!Array.isArray(planned)||!planned.length||planned.length*names.length>1000 ||
      planned.some(day=>typeof day!=='string'||!sevenDays(day).length)||
      (!weekdays && planned.some(d=>!sevenDays(planned[0]).includes(d))) ||
      (weekdays!==undefined && (!Array.isArray(weekdays)||typeof end!=='string'||typeof start!=='string'))) return 400
  let days:string[]=planned
  if (materialId!=null && (typeof materialId!=='number'||!Number.isSafeInteger(materialId))) return 400
  db.exec('BEGIN IMMEDIATE')
  try {
    const view=dashboard(db,user,child)
    if(view.childId!==child || !view.accounts.some(a=>a.id===child && a.enabled)) return 403
    if(lesson && view.epiTasks?.some(e=>e.lesson===lesson && names.includes(e.title))) return 409
    const original=view.tasks.find(t=>t.id===editId)
    if(editId!=null && !original) return 404
    if(materialId!=null && materialId!==original?.materialId && !view.materials.some(m=>m.id===materialId)) return 400
    if(future && !original?.series) return 400
    if(original && (original.state!=='ready'||names.length!==1||(!future && days.length!==1))) return 409
    if(future && original) {
      if(days.some(d=>d<original.day)) return 400
      days=availableDays(view,original,days)
      if(!days.length) return 409
    }
    const previous=original ? affected(view.tasks,original,!!future) : []
    if(original && JSON.stringify(data.versions)!==JSON.stringify(previous.map(t=>[t.id,t.version]))) return 409
    const ids=new Set(previous.map(t=>t.id))
    if(duplicateDays([...view.tasks.filter(t=>!ids.has(t.id)),...view.deleted],names,days).length) return 409
    const insert=db.prepare(`INSERT INTO tasks(id,family,child,day,title,points)
      SELECT last_id+1,?,?,?,?,? FROM task_sequence WHERE singleton=1`)
    const link=db.prepare(`INSERT OR REPLACE INTO schedule_items(task,material,series,weekdays,until_day)
      VALUES(?,?,?,?,?)`)
    const setTime=db.prepare('INSERT OR REPLACE INTO task_times(task,first,last) VALUES(?,?,?)')
    const clearTime=db.prepare('DELETE FROM task_times WHERE task=?')
    const update=db.prepare('UPDATE tasks SET day=?,title=?,points=?,version=version+1 WHERE id=?')
    for(const title of names) {
      const series=weekdays ? randomUUID() : null
      for(const day of days) {
        const old=previous.shift()
        if(old) update.run(day,title,points,old.id)
        const id=old?.id ?? insert.run(user.family,child,day,title,points).lastInsertRowid
        if(typeof lesson==='string') db.prepare('INSERT INTO epi_tasks(task,lesson,title) VALUES(?,?,?)').run(id,lesson,title)
        if(typeof first==='number' && typeof last==='number') setTime.run(id,first,last)
        else if(old && first===null) clearTime.run(id)
        link.run(id,materialId??null,series,weekdays?JSON.stringify(weekdays):null,typeof end==='string'?end:null)
      }
    }
    // Only untouched, generated occurrences can be removed when shortening a series.
    for (const old of previous) db.prepare("DELETE FROM tasks WHERE id=? AND state='ready'").run(old.id)
    db.exec('COMMIT')
    return 200
  } finally {
    if(db.isTransaction) db.exec('ROLLBACK')
  }
}
