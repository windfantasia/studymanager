import {clock} from '../shared/slots.ts'
import React, {useEffect, useRef, useState} from 'react'
import {sevenDays} from '../shared/calendar.ts'
import {affected, availableDays, duplicateDays, repeatDays} from '../shared/schedule.ts'
import type {Dashboard,Task} from '../shared/model.ts'

type Props = {
  view:Dashboard; today:string; busy:boolean
  submit:(input:object)=>Promise<boolean>
  source?:Task; copy?:boolean; close?:()=>void
}

function DateField({label,value,set,min}:{label:string;value:string;set:(date:string)=>void;min?:string}) {
  return <label>{label}
    <span className="dateField">
      <span className="dateText" aria-hidden="true">{value ? value.replaceAll('-', '. ') + '.' : '날짜 선택'}</span>
      <input type="date" required min={min} value={value} onChange={e=>set(e.target.value)}/>
    </span>
  </label>
}

export function PlanForm({view,today,busy,submit,source,copy,close}:Props) {
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  const edit=copy ? undefined : source
  const [snapshot]=useState(view.tasks)
  const [future,setFuture]=useState(false)
  const [text,setText]=useState(source?.title ?? '')
  const [start,setStart]=useState(copy && source ? sevenDays(source.day)[1] : source?.day ?? today)
  const [end,setEnd]=useState(edit?.untilDay ?? sevenDays(start)[6])
  const [selected,setSelected]=useState([start])
  const [mode,setMode]=useState('once')
  const [custom,setCustom]=useState<number[]>(edit?.weekdays ? JSON.parse(edit.weekdays) : [1,3,5])
  const [notice,setNotice]=useState('')
  const [material,setMaterial]=useState(source?.materialId ?? 0)
  const [first,setFirst]=useState(source?.first??-1)
  const [last,setLast]=useState(source?.last??19)
  const [points,setPoints]=useState(String(source?.points ?? 10))
  const weekdays=mode==='daily'?[0,1,2,3,4,5,6]:mode==='workdays'?[1,2,3,4,5]:custom
  const planned=mode==='once'?selected:repeatDays(start,end,weekdays)
  const days=future && edit ? availableDays(view,edit,planned) : planned
  const titles=text.split('\n').map(t=>t.trim()).filter(Boolean)
  const previous=edit ? affected(snapshot,edit,future) : []
  const ids=new Set(previous.map(t=>t.id))
  const count=titles.length*days.length
  const invalid=titles.length>30 || titles.some(t=>t.length>100) || count>1000
  const conflicts=invalid?[]:duplicateDays([...view.tasks.filter(t=>!ids.has(t.id)),...view.deleted],titles,days)
  const form=<form onSubmit={async e=>{
    e.preventDefault()
    if(!count || invalid || conflicts.length) return
    if(future && !confirm('시작 전 과제 '+previous.length+'건을 새 일정 '+count+'건으로 변경할까요? 학습을 시작한 과제는 유지됩니다.')) return
    const ok=await submit({
      first:first<0?null:first,last:first<0?null:last,
      titles,points:Number(points),materialId:material||null,
      ...(mode==='once'?{days}:{start,end,weekdays}),
      ...(edit?{editId:edit.id,versions:previous.map(t=>[t.id,t.version]),future}:{})
    })
    if(!ok) return setNotice('저장하지 못했습니다. 변경된 일정과 중복 과제를 확인하세요.')
    if(close) return dialog.current?.close()
    setNotice(count+'개 과제를 등록했습니다.')
    setText('')
  }}>
    <fieldset disabled={busy} onChange={()=>setNotice('')}>
      {edit?.series && <label>변경 범위<select value={future?'future':'one'} onChange={e=>{
        const all=e.target.value==='future'
        setFuture(all)
        setMode(all?'custom':'once')
        setSelected([start])
      }}>
        <option value="one">이 과제만</option>
        <option value="future">이 과제와 이후의 시작 전 일정</option>
      </select></label>}
      <label>과목 · 교재<select name="material" value={material} onChange={e=>setMaterial(Number(e.target.value))}>
        <option value="0">선택 안 함</option>
        {source?.materialId && !view.materials.some(m=>m.id===source.materialId) &&
          <option value={source.materialId} disabled={copy}>{source.subject} · 숨긴 교재</option>}
        {view.materials.map(m=><option key={m.id} value={m.id}>{[m.subject,m.book].filter(Boolean).join(' · ')}</option>)}
      </select></label>
      <label>학습 내용{edit ?
        <input name="title" required maxLength={100} value={text} onChange={e=>setText(e.target.value)}/> :
        <textarea name="title" rows={2} required value={text} maxLength={3030} onChange={e=>setText(e.target.value)}
          placeholder="한 줄에 과제 하나씩 입력하세요"/>}</label>
      <DateField label="시작일" value={start} min={future?edit?.day:undefined} set={day=>{
        setStart(day);setSelected(day?[day]:[])
        if(day && end<day)setEnd(sevenDays(day)[6])
      }}/>
      <div className="timePick">
        <label>시작 시간<select value={first} onChange={e=>{
          const slot=Number(e.target.value)
          setFirst(slot)
          if(slot>=0) setLast(Math.min(48,slot+(first<0?1:last-first)))
        }}>
          <option value={-1}>시간 미지정</option>
          {Array.from({length:48},(_,i)=><option key={i} value={i}>{clock(i)}</option>)}
        </select></label>
        {first>=0 && <label>종료 시간<select value={last} onChange={e=>setLast(Number(e.target.value))}>
          {Array.from({length:48-first},(_,i)=>first+i+1).map(i=><option key={i} value={i}>{clock(i)}</option>)}
        </select></label>}
      </div>
      {(!edit||future) && <label>반복 일정<select value={mode} onChange={e=>setMode(e.target.value)}>
        <option value="once">직접 날짜 선택</option><option value="daily">매일</option>
        <option value="workdays">평일</option><option value="custom">요일 지정</option>
      </select></label>}
      {mode==='once' && !edit && <>
        <div>학습할 날짜를 선택하세요</div>
        <div className="dates">{sevenDays(start).map(day=>{
          const checked=selected.includes(day)
          return <button key={day} type="button" aria-pressed={checked} onClick={()=>{
            setNotice('')
            setSelected(checked?selected.filter(d=>d!==day):[...selected,day].sort())
          }}>{day.slice(5).replace('-','/')} {'일월화수목금토'[new Date(day).getUTCDay()]}</button>
        })}</div>
      </>}
      {mode==='custom' && <div className="dates">{[1,2,3,4,5,6,0].map(day=>
        <button key={day} type="button" aria-pressed={custom.includes(day)} onClick={()=>{
          setNotice('')
          setCustom(custom.includes(day)?custom.filter(n=>n!==day):[...custom,day])
        }}>{'일월화수목금토'[day]}요일</button>)}</div>}
      {mode!=='once' && <DateField label="종료일" min={start} value={end} set={setEnd}/>}
      <label>과제당 포인트<input type="number" min="1" step="1" value={points} onChange={e=>setPoints(e.target.value)} required/></label>
      {planned.length>days.length && <p>이미 시작했거나 삭제한 날짜 {planned.length-days.length}건은 제외합니다.</p>}
      {!days.length && <p>학습할 날짜와 요일을 선택하세요. 최대 기간은 366일입니다.</p>}
      {invalid && <p>한 번에 30줄, 줄당 100자, 총 1,000개까지 등록 가능합니다.</p>}
      {conflicts.length>0 && <p role="alert">중복 {conflicts.length}건 (삭제한 과제 포함)<br/>{conflicts.slice(0,4).join(', ')}</p>}
      {mode!=='once' && days.length>0 && <p>{days[0]} ~ {days.at(-1)} · {days.length}일</p>}
      <button disabled={!count || invalid || !!conflicts.length}>{edit ? '수정 저장' : count+'개 과제 등록'}</button>
    </fieldset>
    <div role="status">{notice}</div>
  </form>
  if(!source) return <details><summary>주간 학습 계획 추가</summary>{form}</details>
  return <dialog className="settings" ref={dialog} onClose={close} aria-label={copy?'과제 복사':'과제 수정'}>
    <div className="settingsTop"><div className="row">
      <h2>{copy?'과제 복사':'과제 수정'}</h2>
      <button className="quiet" aria-label="닫기" onClick={()=>dialog.current?.close()}>×</button>
    </div></div>
    <div className="settingsPanel">{form}</div>
  </dialog>
}
