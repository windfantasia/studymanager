import type { DatabaseSync } from 'node:sqlite'
import { initialize, manage } from '../src/server/accounts.ts'
import { seed } from '../src/server/study.ts'

export function family(db:DatabaseSync,parent='parent-test',child='child-test') {
  initialize(db,'admin-test')
  seed(db)
  for (const role of ['parent','child']) {
    const status = manage(db,{id:'admin',family:'home',role:'admin'},{
      action:'create',role,username:role,name:role,password:role==='parent'?parent:child,legacy:role==='child'
    })
    if (status !== 200) throw Error('invalid fixture')
  }
}
