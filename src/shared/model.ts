export type User = { family: string; id: string; role: 'admin' | 'parent' | 'child' }
export type Account = Pick<User,'id'|'role'> & {username:string; name:string; enabled:number}
export type Material = { id: number; subject: string; book: string }
export type Task = {
  first?:number|null; last?:number|null
  note?:string; approvedAt?:number
  materialId?: number | null; series?: string | null; weekdays?: string | null; untilDay?: string | null
  subject: string | null; book: string | null
  id: number; title: string; day: string; points: number; version: number
  state: 'ready' | 'active' | 'pending' | 'retry' | 'done'
  elapsed: number; started: number | null
}
export type DeletedTask = Pick<Task, 'id' | 'title' | 'day' | 'version' | 'state' | 'points' | 'series'>
type Reward = {id:number;name:string;price:number}
export type EpiLesson = {
  months:string[]; month:string; days:string[]; day:string; notices:string[]; titles:string[]
}
export type Dashboard = {
  epiUrl?:string; epiTasks?:{lesson:string;title:string;task:number}[]
  ledger:{amount:number;reason:string;at:number}[]
  rewards:Reward[]
  requests:(Reward & {reward:number;status:'pending'|'accept'|'reject';at:number})[]
  name:string; accounts:Account[]; legacy:boolean; childId:string; deleted: DeletedTask[]; role: User['role']; tasks: Task[]; materials: Material[]; balance: number; now: number }
export const transitions = {
  start: { role: 'child', from: ['ready', 'retry'], to: 'active' },
  submit: { role: 'child', from: ['active'], to: 'pending' },
  approve: { role: 'parent', from: ['pending'], to: 'done' },
  retry: { role: 'parent', from: ['pending'], to: 'retry' }
} as const
