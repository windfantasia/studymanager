import React, {useEffect, useRef, useState} from 'react'
import type {Dashboard} from '../shared/model.ts'

type Props = {
  view:Dashboard
  busy:boolean
  request:(path:string, body:object) => Promise<boolean | undefined>
}

function Panel({title,children,inDialog,open}: {title:string;children:React.ReactNode;inDialog:boolean;open?:boolean}) {
  return !inDialog ? <details open={open}><summary>{title}</summary>{children}</details>
    : <div className="settingsPanel">{children}</div>
}

export function ParentSettings(props:Props & {close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [password,setPassword]=useState(false)
  useEffect(()=>{ dialog.current?.showModal() },[])
  return <dialog ref={dialog} className="settings" aria-labelledby="settingsTitle" onClose={props.close}>
    <div className="settingsTop">
      <div className="row">
        <h2 id="settingsTitle">계정 설정</h2>
        <button aria-label="설정 닫기" className="quiet" onClick={()=>dialog.current?.close()}>×</button>
      </div>
      <div className="row">
        <button aria-pressed={!password} disabled={props.busy} onClick={()=>setPassword(false)}>자녀 계정 관리</button>
        <button aria-pressed={password} disabled={props.busy} onClick={()=>setPassword(true)}>내 비밀번호 변경</button>
      </div>
    </div>
    {password ? <Password {...props}/> : <Accounts {...props}/>}
  </dialog>
}

export function Accounts({view,busy,request}: Props) {
  const admin = view.role === 'admin'
  const [role,setRole] = useState(admin ? 'parent' : 'child')
  const [message,notify] = useState('')
  const [target,edit] = useState('')
  async function save(body:object) {
    const ok = await request('accounts',body)
    notify(ok ? '처리했습니다.' : '아이디 중복과 비밀번호 조건을 확인해 주세요.')
    if (ok) edit('')
    return ok
  }
  return <div className="accounts">
    <Panel inDialog={!admin} open title="가족 계정 등록">
      <form onSubmit={async e=>{
        e.preventDefault()
        const form=e.currentTarget
        const data=new FormData(form)
        if (data.has('legacy') && !confirm('기존 학습 기록과 포인트를 이 자녀에게 연결할까요?')) return
        if (await save({...Object.fromEntries(data),role,action:'create'})) form.reset()
      }}>
        {admin && <label>계정 유형<select value={role} onChange={e=>setRole(e.target.value)}>
          <option value="parent">부모</option><option value="child">자녀</option>
        </select></label>}
        <label>이름<input name="name" required maxLength={24}/></label>
        <label>아이디<input name="username" autoCapitalize="none" autoComplete="off" required
          pattern="[A-Za-z0-9._\-]{3,32}" placeholder="영문, 숫자 등 3~32자"/></label>
        <label>초기 비밀번호<input name="password" type="password" autoComplete="new-password"
          required maxLength={128} minLength={role==='child'?4:8}
          placeholder={role==='child'?'숫자 4자리 또는 8자 이상':'8자 이상'}/></label>
        {role==='child' && view.legacy && <label><input type="checkbox" name="legacy"/> 기존 학습 기록 연결</label>}
        <button disabled={busy}>{role==='child'?'자녀 등록':'부모 등록'}</button>
        <div role="status">{message}</div>
      </form>
      {view.accounts.map(a=><div className="person" key={a.id}>
        <strong>{a.name} · {a.role==='child'?'자녀':'부모'}</strong>
        <div>{a.username} · {a.enabled?'사용 중':'사용 중지'}</div>
        <button disabled={busy} onClick={()=>edit(target===a.id?'':a.id)}>비밀번호 재설정</button>
        <button disabled={busy} onClick={()=>void save({action:'revoke',id:a.id})}>모든 기기 로그아웃</button>
        <button disabled={busy} onClick={()=>{
          if (!a.enabled || confirm(a.name+' 계정 사용을 중지할까요?')) void save({action:a.enabled?'disable':'enable',id:a.id})
        }}>{a.enabled?'사용 중지':'다시 활성화'}</button>
        {target===a.id && <form onSubmit={e=>{
          e.preventDefault()
          void save({action:'reset',id:a.id,password:new FormData(e.currentTarget).get('password')})
        }}>
          <label>새 비밀번호<input required type="password" name="password" autoComplete="new-password"
            placeholder={a.role==='child'?'숫자 4자리 또는 8자 이상':'8자 이상'}/></label>
          <button disabled={busy}>재설정 후 로그아웃</button>
        </form>}
      </div>)}
    </Panel>
  </div>
}

export function Password({busy,request,view}:Props) {
  const [error,setError]=useState('')
  return <Panel inDialog={view.role==='parent'} title="내 비밀번호 변경">
    <form onSubmit={async e=>{
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      if (data.get('password')!==data.get('repeat')) return setError('새 비밀번호가 일치하지 않습니다.')
      if (!await request('password',{current:data.get('current'),password:data.get('password')}))
        setError('현재 비밀번호와 새 비밀번호 조건을 확인하세요.')
    }}>
      <label>현재 비밀번호<input type="password" name="current" required autoComplete="current-password"/></label>
      <label>새 비밀번호<input type="password" name="password" required autoComplete="new-password"/></label>
      <label>새 비밀번호 확인<input type="password" name="repeat" required autoComplete="new-password"/></label>
      <p>8자 이상 입력하세요.</p>
      <button disabled={busy}>변경 후 모든 기기 로그아웃</button>
      <div role="status">{error}</div>
    </form>
  </Panel>
}
