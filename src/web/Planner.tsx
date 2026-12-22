import {Popup} from './Popup.tsx'
import React,{useEffect,useRef,useState} from 'react'
import type {Task} from '../shared/model.ts'
import {seoulDay} from '../shared/calendar.ts'
import {clock,currentTasks,range,slotAt} from '../shared/slots.ts'

const korea=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
function useNow(server:number) {
  const [tick,setTick]=useState(Date.now)
  const offset=useRef(server-Date.now())
  useEffect(()=>{offset.current=server-Date.now();setTick(Date.now())},[server])
  useEffect(()=>{
    const timer=setInterval(()=>setTick(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  return tick+offset.current
}

type Props={tasks:Task[];server:number;open:(task:Task)=>void}

export function Now({tasks,server,open}:Props) {
  const now=useNow(server)
  const day=seoulDay(now)
  const current=currentTasks(tasks,day,slotAt(now))
  return <div className="now">
    <div><b>지금 할 일</b>
      {current.length===0 && <p>지금 예정된 과제가 없어요.</p>}
      {current.map(t=><button key={t.id} onClick={()=>open(t)}>{t.title} · {range(t)} ↗</button>)}
    </div>
    <time><small>한국 시간 · {day.slice(5).replace('-','/')}</small>{korea.format(now)}</time>
  </div>
}

export function Timetable({tasks,server,open,selected,add}:Props & {selected:string;add?:(slot:number)=>void}) {
  const [period,setPeriod]=useState(0)
  const day=selected||seoulDay(server)
  const list=tasks.filter(t=>t.day===day)
  const [from,to]=[[0,48],[0,24],[24,36],[36,48]][period]
  const slots=Array.from({length:48},()=>[] as Task[])
  for(const task of list) {
    if(task.first==null || task.last==null) continue
    for(let i=task.first;i<task.last;i++) slots[i].push(task)
  }
  const loose=list.filter(t=>t.first==null).length
  const current=day===seoulDay(server)?slotAt(server):-1
  return <div className="planner timetable">
    <div className="scheduleTitle"><h2>{day===seoulDay(server)?'오늘의 시간표':'시간표'}</h2>
      <span>{day.slice(5).replace('-','/')} · {['09:00–21:00','09:00–12:00','12:00–18:00','18:00–21:00'][period]}</span>
    </div>
    <div className="periods">{['하루 전체','오전','오후','저녁'].map((label,i)=>
      <button key={label} aria-pressed={period===i} onClick={()=>setPeriod(i)}>{label}</button>)}</div>
    <div className="slotList" key={period} aria-label="30분 단위 시간표" role="region" tabIndex={0}>
      {slots.map((entries,i)=>{
        if(i<from || i>=to || (!entries.length && (i<18 || i>=42))) return null
        return <div className={'timeRow'+(current===i?' current':'')} key={i}>
          <div className="slotTime">{clock(i)}<small>~{clock(i+1)}</small></div>
          <div>{entries.length ? entries.map(t=>
            <button className="lesson" key={t.id} onClick={()=>open(t)}>
              <span>{[t.subject,t.book].filter(Boolean).join(' · ')} {range(t)}</span>
              <b>{t.title}</b><em>{t.state==='done'?'완료':t.state==='pending'?'대기':t.state==='active'?'공부 중':'↗'}</em>
            </button>) : add ?
            <button className="blankSlot" aria-label={clock(i)+' 과제 등록'} onClick={()=>add(i)}>일정 없음 <b>＋</b></button>
            : <span className="blankSlot">일정 없음</span>}
          </div>
        </div>
      })}
    </div>
    {loose>0 && <small>시간 미지정 · {loose}개</small>}
  </div>
}

export function Focus() {
  const [opened,setOpened]=useState(false)
  const [minutes,setMinutes]=useState(25)
  const [left,setLeft]=useState(1500)
  const [end,setEnd]=useState(0)
  const audio=useRef<AudioContext|null>(null)
  useEffect(()=>()=>{void audio.current?.close()},[])
  useEffect(()=>{
    if(!end) return
    function update(){
      const remaining=Math.max(0,Math.ceil((end-Date.now())/1000))
      setLeft(remaining)
      if(remaining) return
      setEnd(0)
      const context=audio.current
      if(context){
        const tone=context.createOscillator()
        const gain=context.createGain()
        gain.gain.setValueAtTime(.12,context.currentTime)
        gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+1)
        tone.frequency.value=740
        tone.connect(gain).connect(context.destination)
        tone.start()
        tone.stop(context.currentTime+1)
      }
    }
    const timer=setInterval(update,250)
    return ()=>clearInterval(timer)
  },[end])
  function toggle(){
    if(end){setEnd(0);setLeft(Math.max(0,Math.ceil((end-Date.now())/1000)));return}
    if(window.AudioContext){
      audio.current??=new AudioContext()
      void audio.current.resume()
    }
    const duration=left||minutes*60
    setLeft(duration)
    setEnd(Date.now()+duration*1000)
  }
  const time=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')
  return <>
    <button className="focusButton" aria-haspopup="dialog" onClick={()=>setOpened(true)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="14" r="8"/><path d="M9 2h6M12 2v4m6 2 2-2m-8 4v4l3 2"/>
      </svg>
      집중 타이머{!left?' · 완료':end||left<minutes*60?' · '+time:''}
    </button>
    {opened && <Popup title="집중 타이머" close={()=>setOpened(false)}>
    <div className="focus">
    <div className="row"><strong>{time}</strong>
      <select aria-label="집중 시간" disabled={!!end} value={minutes} onChange={e=>{
        setMinutes(Number(e.target.value));setLeft(Number(e.target.value)*60)
      }}>{[1,5,10,15,20,25,30,40,45,50,60].map(m=><option key={m} value={m}>{m}분</option>)}</select>
    </div>
    <div className="row">
      <button onClick={toggle}>{end?'일시정지':left && left<minutes*60?'계속하기':'집중 시작'}</button>
      <button className="quiet" onClick={()=>{setEnd(0);setLeft(minutes*60)}}>초기화</button>
    </div>
    <div role="status">{!left && '집중 시간 끝! 잠시 쉬어 가세요.'}</div>
    <small>과제 학습 시간은 공부 시작을 눌러 기록해요.</small>
  </div>
    </Popup>}
  </>
}
