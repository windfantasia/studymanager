import React,{useState} from 'react'
import type {Dashboard,Task} from '../shared/model.ts'
import {seoulDay} from '../shared/calendar.ts'
import {summarize} from '../shared/week.ts'

type Actions={busy:boolean;request:(path:string,body:object)=>Promise<unknown>}

export function StudyNote({task,editable,busy,request}:Actions & {task:Task;editable:boolean}) {
  const [draft,setDraft]=useState<string>()
  const [message,setMessage]=useState('')
  if(!editable) return task.note ? <p className="memo"><b>학습 메모</b><br/>{task.note}</p> : null
  return <details className="note">
    <summary>학습 메모{task.note?' · 작성됨':''}</summary>
    <form onSubmit={async e=>{
      e.preventDefault()
      if(await request('rewards',{action:'note',id:task.id,body:draft})) {
        setDraft(undefined)
        setMessage('저장했습니다.')
      } else setMessage('저장하지 못했습니다. 과제 상태를 확인하세요.')
    }}>
      <textarea aria-label="학습 메모" value={draft??task.note??''} maxLength={500}
        placeholder="배운 점이나 어려웠던 부분을 적어 보세요" onChange={e=>{
          setDraft(e.target.value);setMessage('')
        }}/>
      <button disabled={busy||draft===undefined}>메모 저장</button>
      <div role="status">{message}</div>
    </form>
  </details>
}

function Monthly({view}:{view:Dashboard}) {
  const today=seoulDay(view.now).slice(0,7)
  const [month,setMonth]=useState(today)
  const months=Array.from(new Set([today,month,...view.tasks.map(t=>t.day.slice(0,7))])).sort().reverse()
  const tasks=view.tasks.filter(t=>t.day.startsWith(month))
  const stats=summarize(tasks,view.now)
  const subjects=new Map<string,number>()
  for(const task of tasks) {
    const name=task.subject||'미분류'
    const active=task.started===null?0:Math.max(0,view.now-task.started)
    subjects.set(name,(subjects.get(name)??0)+task.elapsed+active)
  }
  const stickers=tasks.filter(t=>t.state==='done').reverse()
  return <div className="recordBody">
    <label>학습 월<select value={month} onChange={e=>setMonth(e.target.value)}>
      {months.map(m=><option key={m}>{m}</option>)}
    </select></label>
    <b>월간 달성률 {tasks.length?stats.percent+'%':'—'} · {stats.done}/{tasks.length}개</b>
    <progress value={stats.percent} max={100} aria-label="월간 달성률"/>
    <h3>과목별 학습 시간</h3>
    {!tasks.length && <p>등록된 과제가 없습니다.</p>}
    {[...subjects].map(([name,ms])=><div className="entry" key={name}>
      <span>{name}</span><b>{Math.floor(ms/60000)}분 {Math.floor(ms/1000)%60}초</b>
    </div>)}
    <h3>성장 기록 · 스티커 {stickers.length}장</h3>
    <p>과제 날짜 기준으로 집계해요. 승인된 과제마다 별 스티커를 한 장 받아요.</p>
    <div className="history">{stickers.map(t=><div className="entry" key={t.id}>
      <span><small>{t.day}{t.approvedAt ? " · 승인 "+seoulDay(t.approvedAt):""}</small>⭐ {t.title}</span>
    </div>)}</div>
  </div>
}

export function Records({view,busy,request}:Actions & {view:Dashboard}) {
  const parent=view.role==='parent'
  const pending=view.requests.filter(r=>r.status==='pending')
  const [message,setMessage]=useState('')
  const [panel,setPanel]=useState('')
  async function send(action:string,id?:number,fields?:object) {
    const ok=await request('rewards',{action,id,...fields})
    setMessage(ok?'처리했습니다.':'처리하지 못했습니다. 중복 여부와 잔액을 확인하세요.')
    return ok
  }
  const tabs=['보상 상점','포인트 내역','월간 통계 · 성장 기록']
  return <details className="records">
    <summary>보상과 학습 기록{pending.length>0 && ' · 신청 '+pending.length+'건'}</summary>
    <div className="recordTabs">{tabs.map((name,i)=><button key={name} aria-pressed={(panel||tabs[0])===name}
      onClick={()=>{setPanel(name);setMessage('')}}>{i===2?'성장 기록':name}</button>)}</div>
    {panel===tabs[2]?<Monthly view={view}/> : panel===tabs[1]?<div className="recordBody">
      <b>내역 합계 {view.ledger.reduce((sum,r)=>sum+r.amount,0)} P</b>
      {!view.ledger.length && <p>아직 포인트 내역이 없습니다.</p>}
      <div className="history">{view.ledger.map((r,i)=><div className="entry" key={i}>
        <span><small>{seoulDay(r.at)}</small>{r.reason}</span><b>{r.amount>0?'+':''}{r.amount} P</b>
      </div>)}</div>
    </div>:<>
      <div className="recordBody">
        <div role="status">{message}</div>
        {pending.map(r=><div className="order" key={r.id}>
          <small>{seoulDay(r.at)} · 신청 중</small>
          <b>{r.name} · {r.price} P</b>
          {parent && <div className="row">
            <button disabled={busy} className="quiet" onClick={()=>send('reject',r.id)}>거절</button>
            <button disabled={busy||r.price>view.balance} onClick={()=>send('accept',r.id)}>
              {r.price>view.balance?'잔액 부족':'보상 승인'}</button>
          </div>}
        </div>)}
        <h3>보상 상점 · {view.balance} P</h3>
        {!view.rewards.length && <p>아직 등록된 보상이 없습니다.</p>}
        {view.rewards.map(r=>{
          const waiting=pending.some(q=>q.reward===r.id)
          return <div className="entry" key={r.id}>
            <span>{r.name}<small>{r.price} P</small></span>
            {!parent && <button disabled={busy||waiting||view.balance<r.price} onClick={()=>send('ask',r.id)}>
              {waiting?'신청 중':view.balance<r.price?'잔액 부족':'신청하기'}</button>}
          </div>
        })}
      </div>
      {view.requests.length>pending.length && <div className="recordBody history">
        <h3>신청 결과</h3>
        {view.requests.filter(r=>r.status!=='pending').map(r=><div className="entry" key={r.id}>
          <span><small>{seoulDay(r.at)} 신청 · {r.price} P</small>{r.name}</span>
          <b>{r.status==='accept'?'승인':'거절'}</b>
        </div>)}
      </div>}
    </>}
  </details>
}

export function RewardForm({request,busy,close}:Actions & {close:()=>void}) {
  const [error,setError]=useState('')
  return <form onSubmit={async e=>{
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    if(await request('rewards',{action:'create',name:data.get('reward'),price:Number(data.get('price'))})) close()
    else setError('보상 이름과 가격, 중복 여부를 확인하세요.')
  }}>
    <label>보상 이름<input required maxLength={60} name="reward" placeholder="예) 주말 영화 고르기"/></label>
    <label>가격 (P)<input required type="number" min="1" name="price"/></label>
    <button disabled={busy}>보상 등록</button>
    {error && <p role="alert">{error}</p>}
  </form>
}
