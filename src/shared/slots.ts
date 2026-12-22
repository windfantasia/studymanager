import type {Task} from './model.ts'

export function clock(slot:number) {
  return String(Math.floor(slot/2)).padStart(2,'0')+(slot%2?':30':':00')
}

export function range(task:Task) {
  return task.first==null || task.last==null ? '' : clock(task.first)+'–'+clock(task.last)
}

export function slotAt(now:number) {
  return Math.floor((now+9*3600000)/1800000)%48
}

export function currentTasks(tasks:Task[],day:string,slot:number) {
  return tasks.filter(t=>t.day===day && t.state!=='done' && t.state!=='pending' &&
    t.first!=null && t.last!=null && t.first<=slot && slot<t.last)
}
