import {EpiImport} from './EpiImport.tsx'
import {Popup} from './Popup.tsx'
import {Now,Timetable,Focus} from './Planner.tsx'
import {range} from '../shared/slots.ts'
import { RewardForm, Records, StudyNote } from './Records.tsx'
import { Accounts, Password, ParentSettings } from './Accounts.tsx'
import { Week } from './Week.tsx'
import { Materials } from './Materials.tsx'
import { PlanForm } from './PlanForm.tsx'
import { seoulDay } from '../shared/calendar.ts'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Dashboard, Task } from '../shared/model.ts'
import './style.css'

const labels = { ready:'시작 전', active:'공부 중', pending:'승인 대기', retry:'다시 풀기', done:'완료' }

function Timer({task, offset}: {task: Task; offset: number}) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (task.started === null) return
    const timer = setInterval(() => tick(n => n+1), 1000)
    return () => clearInterval(timer)
  }, [task.started])
  const extra = task.started === null ? 0 : Math.max(0, Date.now()+offset-task.started)
  const seconds = Math.floor((task.elapsed+extra)/1000)
  return <strong>{Math.floor(seconds/60)}분 {seconds%60}초</strong>
}

const savedIdKey='study.savedUsername'
function savedId() {
  try { return localStorage.getItem(savedIdKey) ?? '' }
  catch { return '' }
}

function App() {
  const [remembered,remember]=useState(savedId)
  function saveId(id:string) {
    remember(id)
    try {
      if(id) localStorage.setItem(savedIdKey,id)
      else localStorage.removeItem(savedIdKey)
    } catch { /* Storage may be disabled on shared devices. */ }
  }
  const [view, setView] = useState<Dashboard | null>(null)
  const child = useRef('')
  const [error, setError] = useState('')
  const [editor,openEditor]=useState<{source?:Task;copy?:boolean;slot?:number;panel?:'epi'|'materials'|'reward'} | null>(null)
  const [settings, showSettings] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, select] = useState('')
  const [chosenFilter, setFilter] = useState<string | null>(null)
  const filter = chosenFilter ?? (view?.role === 'child' ? 'open' : 'all')
  const tasks = view?.tasks.filter(task => !selected || task.day === selected) ?? []
  const visible = tasks.filter(task => {
    if (filter === 'open') return task.state !== 'done' && (view?.role !== 'child' || task.state !== 'pending')
    return filter === 'all' || task.state === filter
  })
  const groups=new Map<string,Task[]>()
  for(const t of visible) {
    const name=t.subject||'미분류'
    if(!groups.has(name)) groups.set(name,[])
    groups.get(name)!.push(t)
  }
  function openTask(task:Task) {
    select(task.day)
    setFilter('all')
    requestAnimationFrame(()=>document.getElementById('task-'+task.id)?.focus())
  }
  const canAdd=view?.role==='parent' && view.accounts.some(a=>a.id===view.childId && a.enabled)
  const closeEditor=()=>openEditor(null)
  const done = view?.tasks.filter(task => task.state === 'done').length ?? 0
  const offset = useRef(0)
  const sequence = useRef(0)
  const writing = useRef(false)

  async function request(path = 'tasks', body?: object, target = child.current) {
    if (writing.current) return
    const current = ++sequence.current
    if (body) { writing.current = true; setBusy(true) }
    try {
      const response = await fetch('/api/'+path+'?child='+encodeURIComponent(target), {
        method: body ? 'POST' : 'GET', headers: {'Content-Type':'application/json'},
        body: JSON.stringify(body), cache:'no-store', signal: AbortSignal.timeout(8000)
      })
      if (current !== sequence.current) return
      if (response.status === 401 || response.status === 204) {
        child.current = ''
        history.replaceState(null,'','#/login')
        openEditor(null)
        showSettings(false)
        setView(null)
        select('')
        setFilter(null)
        setError(path === 'login' ? '아이디와 비밀번호를 확인해 주세요.' : '')
      } else if (response.status === 429) {
        const seconds=Number(response.headers.get('Retry-After')||600)
        const retry=new Date(Date.now()+seconds*1000).toLocaleTimeString('ko-KR')
        setError('비밀번호를 5회 연속 틀려 10분간 로그인이 제한됩니다. '+retry+'부터 다시 시도해 주세요.')
      } else if (response.ok) {
        const next: Dashboard = await response.json()
        if (current !== sequence.current) return
        offset.current = next.now - Date.now()

        history.replaceState(null,'','#/'+next.role)
        if (child.current && child.current !== next.childId) openEditor(null)
        child.current = next.childId
        setView(next)
        setError('')
        return true
      } else if (response.status===422) {
        setError('보유 포인트가 부족합니다. 이미 사용한 포인트는 취소할 수 없습니다.')
      } else if (path==='rewards') {
        setError('중복되거나 변경된 항목입니다. 다시 확인해 주세요.')
      } else if (!['plans','accounts','password'].includes(path)) {
        setError(response.status === 409 ? '이미 변경된 과제예요. 잠시 후 새로고침됩니다.' : '요청을 처리하지 못했습니다.')
      }
    } catch {
      if (current === sequence.current) setError('연결을 확인하고 다시 시도해 주세요.')
    } finally {
      if (body) { writing.current = false; setBusy(false) }
    }
  }

  const signedIn = !!view
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void request() }
    refresh()
    const timer = signedIn ? setInterval(refresh, 10000) : undefined
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('online',refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('online',refresh)
    }
  }, [signedIn])

  return <main>
    <header><img src="/book.svg?v=sky" width="42" alt=""/>공부 한 칸
      {view && <span className="account">{view.name}</span>}
      {view?.role==='parent' && <button className="gear" aria-label="계정 설정" title="계정 설정"
        aria-haspopup="dialog" onClick={()=>showSettings(true)}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 2h4l.6 2.5 1.6.7 2.2-1.3 2.7 2.7-1.3 2.2.7 1.6L23 11v4l-2.5.6-.7 1.6 1.3 2.2-2.7 2.7-2.2-1.3-1.6.7L14 24h-4l-.6-2.5-1.6-.7-2.2 1.3-2.7-2.7 1.3-2.2-.7-1.6L1 15v-4l2.5-.6.7-1.6-1.3-2.2 2.7-2.7 2.2 1.3 1.6-.7Z" transform="translate(1.2 .3) scale(.9)"/>
          <circle cx="12" cy="12" r="3.6"/>
        </svg>
      </button>}
      {view && <button className="quiet"  disabled={busy} onClick={() => request('logout',{})}>로그아웃</button>}
    </header>
    {settings && view?.role==='parent' && <ParentSettings view={view} busy={busy} request={request} close={()=>showSettings(false)}/>}
    {view && error && <p role="alert">{error}</p>}
    {!view ? <div className="login">
      <div className="welcome">
        <img src="/study.svg?v=sky" alt=""/>
        <h2>오늘도 한 칸씩,<br/>함께 쌓는 공부 습관</h2>
      </div>
      <form onSubmit={e => {
      e.preventDefault()
      const data=new FormData(e.currentTarget)
      const username=String(data.get('username')).trim()
      void request('login',{username,password:data.get('password')}).then(ok=>{
        if(ok) saveId(data.has('remember')?username:'')
      })
    }}>
      <h1>공부 한 칸 로그인</h1>
      <label>아이디<input name="username" defaultValue={remembered} required autoComplete="username" autoCapitalize="none"/></label>
      <label>비밀번호<input type="password" name="password" required autoComplete="current-password"/></label>
      <label className="rememberId"><input type="checkbox" name="remember" defaultChecked={!!remembered}
        onChange={e=>{if(!e.target.checked) saveId('')}}/>아이디 저장</label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>로그인</button>
    </form></div> : view.role === 'admin' ? <div className="adminPage">
      <section><h1>계정 관리</h1>부모와 자녀의 계정을 등록하고 관리합니다.</section>
      <Accounts view={view} busy={busy} request={request}/>
      <Password view={view} busy={busy} request={request}/>
    </div> : <>
      {view.role==='parent' && (view.childId ? <label>학습할 자녀
        <select value={view.childId} disabled={busy} onChange={async e=>{
          if (await request('tasks',undefined,e.target.value)) {select(''); setFilter(null)}
        }}>{view.accounts.map(a=><option value={a.id} key={a.id}>{a.name} ({a.username}){a.enabled?'':' · 중지'}</option>)}</select>
      </label> : <p>오른쪽 위 설정에서 자녀를 먼저 등록해 주세요.</p>)}
      <div className="studySummary">
        <h1>{view.role==='child'?'나의 학습':'자녀 학습 현황'}</h1>
        <span>{done} / {view.tasks.length}개 완료</span>
        <span className="points">보유 포인트 <b>★ {view.balance} P</b></span>
        {view.role==='child' && <Focus key={view.childId}/>}
      </div>
      <Week key={view.childId} view={view} select={select} selected={selected}>
        <Now server={view.now} tasks={view.tasks} open={openTask}/>
      </Week>
      {view.role==='parent' && <div className="registrationBar">
        <button disabled={!canAdd||busy} onClick={()=>openEditor({})}>＋ 과제 등록</button>
        <button disabled={busy} onClick={()=>openEditor({panel:'materials'})}>과목 · 교재 관리</button>
        <button disabled={!canAdd||busy} onClick={()=>openEditor({panel:'reward'})}>보상 등록</button>
        <button disabled={!canAdd||busy} onClick={()=>openEditor({panel:'epi'})}>에피영어숙제가져오기</button>
        {editor?.panel==='epi' && canAdd ? <EpiImport key={view.childId} view={view} close={closeEditor} busy={busy}
          remember={epiUrl=>setView(old=>old?.role==='parent'?{...old,epiUrl}:old)}
          submit={async plan=>!!(await request('schedules',plan))}/> : editor?.panel==='materials' ? <Popup title="과목 · 교재 관리" close={closeEditor}>
          <Materials items={view.materials} busy={busy} save={async input=>!!(await request('materials',input))}/>
        </Popup> : editor && canAdd && (editor.panel==='reward' ?
          <Popup title="보상 등록" close={closeEditor}><RewardForm request={request} busy={busy} close={closeEditor}/></Popup> :
          <PlanForm {...editor} view={view} today={selected||seoulDay(view.now)} busy={busy}
            close={closeEditor} submit={async plan=>!!(await request('schedules',plan))}/>)}
      </div>}
      <div className="dashboard">
      <aside>
      <Timetable key={view.childId+selected} server={view.now} tasks={view.tasks} selected={selected} open={openTask}
        add={canAdd ? slot=>openEditor({slot}) : undefined}/>
      {view.childId && <Records key={'records'+view.childId} view={view} busy={busy} request={request}/>}
      {view.role === 'parent' && !!view.deleted?.length && <details>
        <summary>삭제한 과제 ({view.deleted.length})</summary>
        {view.deleted.map(task => <div key={task.id} className="trashItem">
          <div><small>{task.day} · {labels[task.state]}</small><br/>{task.title}
            {task.state === 'done' && <small> · 복원 시 +{task.points} P</small>}</div>
          <div className="trashActions">
            <button disabled={busy} onClick={() => request('tasks', {
              id:task.id, version:task.version, action:'restore'
            })}>복원</button>
            <button className="purge" disabled={busy} onClick={() => {
              if (window.confirm([
                task.day + ' · ' + task.title,
                '이 과제를 삭제할까요?',
                '학습 시간과 승인·포인트 기록도 삭제되며 복원할 수 없습니다.'
              ].join('\n'))) {
                void request('tasks',{id:task.id,version:task.version,action:'purge'})
              }
            }}>삭제</button>
          </div>
        </div>)}
      </details>}
      </aside>
      <div className="taskList">
        <div className="taskHeading">
          <h2>{selected ? selected.slice(5).replace('-', '/') + ' 학습' : '학습 목록'}</h2>
          <span>{visible.length}개</span>
        </div>
        <div className="filters" role="group" aria-label="과제 상태">
          {Object.entries({all:'전체', open:'미완료', pending:'승인 대기 중', done:'완료됨'}).map(([key,name]) =>
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{name}</button>)}
        </div>
      {!visible.length && <p>조건에 맞는 과제가 없습니다.</p>}
      {[...groups].map(([subject,items])=>{
        const all=tasks.filter(t=>(t.subject||'미분류')===subject)
        return <div className="subjectCard" key={subject}>
        <div className="subjectName"><h3>{subject}</h3><span>{all.filter(t=>t.state==='done').length}/{all.length} 완료</span></div>
        {items.map(task => {
        const act = (action:string, text:string) =>
          <button disabled={busy} onClick={() => request('tasks',{id:task.id,version:task.version,action})}>{text}</button>
        return <article id={'task-'+task.id} tabIndex={-1} key={task.id} data-state={task.state}>
          <div className="meta taskMeta">
            <span>{task.day} {range(task)}</span><b>{labels[task.state]}</b>
            {view.role === 'parent' && <button className="deleteTask" disabled={busy} onClick={() => {
              const note = task.state === 'done' ? '달성률이 다시 계산되고 보유 포인트에서 ' + task.points + ' P가 제외됩니다.'
                : task.state === 'active' ? '학습 타이머가 멈추고 기존 학습 시간은 보존됩니다.' : ''
              if (window.confirm([task.day + ' · ' + task.title, '이 과제를 삭제할까요?', note,
                '삭제한 과제에서 복원할 수 있습니다.'].filter(Boolean).join('\n'))) {
                void request('tasks', {id:task.id,version:task.version,action:'delete'})
              }
            }}>삭제</button>}
          </div>
          {task.series && <span className="repeatTag">↻ 반복</span>}
          {task.subject && <small>{[task.subject, task.book].filter(Boolean).join(' · ')}</small>}
          <h2>{task.title}</h2>
          <div className="meta"><Timer task={task} offset={offset.current}/>+{task.points} P</div>
          {view.role==='parent' && view.accounts.some(a=>a.id===view.childId && a.enabled) &&
            <div className="taskTools">
              {task.state==='ready' && <button onClick={()=>openEditor({source:task,copy:false})}>수정</button>}
              <button onClick={()=>openEditor({source:task,copy:true})}>복사</button>
            </div>}
          <StudyNote key={view.childId+':'+task.id} task={task} editable={view.role==='child' && task.state!=='done'} busy={busy} request={request}/>
          {view.role === 'child' && (task.state === 'active' ? act('submit','완료 요청') :
            ['ready','retry'].includes(task.state) && act('start',task.state === 'ready' ? '공부 시작' : '다시 시작'))}
          {view.role === 'parent' && task.state === 'pending' &&
            <div className="row">{act('retry','재학습 요청')}{act('approve','승인하기')}</div>}
        </article>
        })}
        </div>
      })}
      </div>
      </div>
    </>}
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
if ('serviceWorker' in navigator && !document.querySelector('script[src*="@vite/client"]')) {
  void navigator.serviceWorker.register('/sw.js')
}
