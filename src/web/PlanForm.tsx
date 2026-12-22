import React, { useState } from 'react'
import { sevenDays } from '../shared/calendar.ts'

import type { Material } from '../shared/model.ts'

type Props = {
  materials: Material[]
  today: string
  busy: boolean
  submit: (plan: { materialId?: number; title: string; points: number; days: string[] }) => Promise<boolean>
}

export function PlanForm({ materials, today, busy, submit }: Props) {
  const [start, setStart] = useState(today)
  const [selected, setSelected] = useState([today])
  const [notice, setNotice] = useState('')
  return <details>
    <summary>주간 학습 계획 추가</summary>
    <form onSubmit={async event => {
      event.preventDefault()
      const form = event.currentTarget
      const data = new FormData(form)
      const ok = await submit({
        materialId: Number(data.get('material')) || undefined,
        title: String(data.get('title')), points: Number(data.get('points')), days: selected
      })
      setNotice(ok ? selected.length + '개 과제를 등록했습니다.' : '등록하지 못했습니다. 중복 계획과 연결 상태를 확인하세요.')
      if (ok) form.reset()
    }}>
      <fieldset disabled={busy} onChange={() => setNotice('')}>
        <label>과목 · 교재<select name="material">
          <option value="">선택 안 함</option>
          {materials.map(m => <option key={m.id} value={m.id}>{[m.subject,m.book].filter(Boolean).join(' · ')}</option>)}
        </select></label>
        <label>학습 내용<input name="title" required maxLength={100} pattern=".*\S.*" placeholder="예) 영어 단어 10개 쓰기"/></label>
        <label>시작일
          <span className="dateField">
            <span className="dateText" aria-hidden="true">{start ? start.replaceAll('-', '. ') + '.' : '날짜 선택'}</span>
            <input type="date" required value={start} onChange={e => {
              setStart(e.target.value)
              setSelected(e.target.value ? [e.target.value] : [])
            }}/>
          </span>
        </label>
        <div>학습할 날짜를 선택하세요</div>
        <div className="dates">
          {sevenDays(start).map(day => {
            const checked = selected.includes(day)
            const weekday = '일월화수목금토'[new Date(day).getUTCDay()]
            return <button key={day} type="button" aria-pressed={checked} onClick={() => {
              setNotice('')
              setSelected(checked ? selected.filter(d => d !== day) : [...selected, day])
            }}>{day.slice(5).replace('-', '/')} {weekday}</button>
          })}
        </div>
        <label>과제당 포인트<input type="number" min="1" step="1" name="points" defaultValue="10" required/></label>
        <button disabled={!selected.length}>{selected.length}개 과제 등록</button>
      </fieldset>
      <div role="status">{notice}</div>
    </form>
  </details>
}
