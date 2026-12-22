import React, { useState } from 'react'
import type { Dashboard } from '../shared/model.ts'
import { seoulDay } from '../shared/calendar.ts'
import { summarize, weekOf } from '../shared/week.ts'

function Achievement({ label, period, done, total, percent }: {
  label: string; period: string; done: number; total: number; percent: number
}) {
  return <div className="achievement">
    <span>{label}</span>
    <small>{period}</small>
    <strong>{total ? percent + '%' : '—'}</strong>
    {total > 0 && <progress aria-label={label} value={done} max={total}
      aria-valuetext={percent + '% (' + done + '/' + total + ')'}/>}
    <small>{total ? done + ' / ' + total + '개 달성' : '과제 없음'}</small>
  </div>
}

export function Week({view, select, selected, children}: {
  children:React.ReactNode
  view: Dashboard
  select: (day: string) => void
  selected: string
}) {
  const today = seoulDay(view.now)
  const [shift, setShift] = useState(0)
  const day = selected || today
  const days = weekOf(day)
  const daily = view.tasks.filter(t => t.day === day)
  const dailyStats = summarize(daily, view.now)
  const tasks = view.tasks.filter(t => days.includes(t.day))
  const stats = summarize(tasks, view.now)
  function move(by: number) {
    setShift(by)
    select(by === 0 ? today : weekOf(today, by)[0])
  }
  return <div className="week">
    <div className="weekNav">
      <button aria-label="이전 주" onClick={() => move(shift - 1)}>‹</button>
      <button onClick={() => move(0)}>{days[0].slice(5)} ~ {days[6].slice(5)} · 이번 주로</button>
      <button aria-label="다음 주" onClick={() => move(shift + 1)}>›</button>
    </div>
    <div className="strip">{days.map((day,i) => {
      const list = tasks.filter(t => t.day === day)
      return <button key={day} aria-label={day} aria-pressed={(selected||today) === day}
        aria-current={today === day ? 'date' : undefined} onClick={() => select(day)}>
        {'월화수목금토일'[i]}<strong>{Number(day.slice(-2))}</strong>
        <progress aria-hidden="true" max={list.length||1} value={list.filter(t=>t.state==='done').length}/>
        <small>{list.length ? list.filter(t => t.state === 'done').length + '/' + list.length : '–'}</small>
      </button>
    })}</div>
    <div className="achievements">
      <Achievement label="일일 달성률" period={day === today ? '오늘' : day.slice(5).replace('-', '/')}
        total={daily.length} done={dailyStats.done} percent={dailyStats.percent}/>
      <Achievement label="주간 달성률" period={days.includes(today) ? '이번 주' : '선택한 주'}
        total={tasks.length} done={stats.done} percent={stats.percent}/>
      {children}
    </div>
    <div className="meta">학습 {stats.minutes}분 · 획득 {stats.points} P
      <button className="quiet" onClick={() => { setShift(0); select('') }}>전체 과제</button>
    </div>
  </div>
}
