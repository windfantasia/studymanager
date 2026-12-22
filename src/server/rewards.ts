import type { DatabaseSync } from 'node:sqlite'
import type { Dashboard, User } from '../shared/model.ts'

export function balance(db:DatabaseSync,family:string,child:string) {
  return Number(db.prepare('SELECT coalesce(sum(amount),0) n FROM ledger WHERE family=? AND child=?')
    .get(family,child)!.n)
}

export function records(db:DatabaseSync,family:string,child:string) {
  const rows=(sql:string)=>db.prepare(sql).all(family,child)
  return {
    balance:balance(db,family,child),
    ledger:rows('SELECT amount,reason,at FROM ledger WHERE family=? AND child=? ORDER BY id DESC'),
    rewards:rows('SELECT id,name,price FROM rewards WHERE family=? AND child=? ORDER BY id DESC'),
    requests:rows(`SELECT q.id,r.id reward,name,price,status,at FROM requests q JOIN rewards r ON r.id=q.reward
      WHERE family=? AND child=? ORDER BY q.id DESC`)
  } as unknown as Pick<Dashboard,'balance'|'ledger'|'rewards'|'requests'>
}

export function rewardAction(db:DatabaseSync,user:User,child:string,data:Record<string,unknown>) {
  const {action,id,name,price}=data
  const family=user.family
  if(action==='note') {
    if(user.role!=='child') return 403
    if(typeof id!=='number'||typeof data.body!=='string'||data.body.length>500) return 400
    return db.prepare(`INSERT OR REPLACE INTO notes(task,body)
      SELECT id,? FROM tasks WHERE id=? AND family=? AND child=? AND state!='done'
      AND NOT EXISTS (SELECT 1 FROM deleted_tasks WHERE task=tasks.id)`)
      .run(data.body.trim(),id,family,user.id).changes ? 200 : 409
  }
  if(action==='ask' ? user.role!=='child'||user.id!==child : user.role!=='parent') return 403
  if(!db.prepare("SELECT 1 FROM accounts WHERE family=? AND id=? AND role='child' AND enabled=1").get(family,child)) return 403
  if(action==='create') {
    if(typeof name!=='string'||!name.trim()||name.length>60||typeof price!=='number'||!Number.isSafeInteger(price)||price<1) return 400
    return db.prepare('INSERT OR IGNORE INTO rewards(family,child,name,price) VALUES(?,?,?,?)')
      .run(family,child,name.trim(),price).changes ? 200 : 409
  }
  if(typeof id!=='number'||!Number.isSafeInteger(id)) return 400
  db.exec('BEGIN IMMEDIATE')
  try {
    if(action==='ask') {
      const item=db.prepare('SELECT price FROM rewards WHERE id=? AND family=? AND child=?').get(id,family,child)
      if(!item) return 404
      if(balance(db,family,child)<Number(item.price)) return 422
      if(!db.prepare('INSERT OR IGNORE INTO requests(reward,at) VALUES(?,?)').run(id,Date.now()).changes) return 409
    } else if(action==='accept'||action==='reject') {
      const item=db.prepare(`SELECT name,price FROM requests q JOIN rewards r ON r.id=q.reward
        WHERE q.id=? AND family=? AND child=? AND status='pending'`).get(id,family,child)
      if(!item) return 409
      if(action==='accept') {
        if(balance(db,family,child)<Number(item.price)) return 422
        db.prepare('INSERT INTO ledger(family,child,amount,reason,at,request) VALUES(?,?,?,?,?,?)')
          .run(family,child,-Number(item.price),'보상 사용 · '+item.name,Date.now(),id)
      }
      db.prepare('UPDATE requests SET status=? WHERE id=?').run(action,id)
    } else return 400
    db.exec('COMMIT')
    return 200
  } finally {
    if(db.isTransaction) db.exec('ROLLBACK')
  }
}
