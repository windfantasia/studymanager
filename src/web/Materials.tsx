import React, { useState } from 'react'
import type { Material } from '../shared/model.ts'

export function Materials({items, busy, save}: {
  items: Material[]
  busy: boolean
  save: (input: object) => Promise<boolean>
}) {
  const [notice, setNotice] = useState('')
  return <details>
    <summary>과목 · 교재 관리</summary>
    <form onSubmit={async event => {
      event.preventDefault()
      const form = event.currentTarget
      const ok = await save(Object.fromEntries(new FormData(form)))
      if (ok) form.reset()
      setNotice(ok ? '추가했습니다.' : '중복 항목 또는 입력 내용을 확인하세요.')
    }}>
      <label>과목명<input name="subject" maxLength={30} required placeholder="수학"/></label>
      <label>교재명 (선택)<input name="book" maxLength={80} placeholder="기초 연산 1권"/></label>
      <button disabled={busy}>목록에 추가</button>
      <div role="status">{notice}</div>
      {items.map(m => <div className="material" key={m.id}>
        <span>{[m.subject, m.book].filter(Boolean).join(' · ')}</span>
        <button type="button" className="quiet" disabled={busy} onClick={async () => {
          const ok = await save({action:'archive', id:m.id})
          setNotice(ok ? '목록에서 숨겼습니다. 기존 과제는 유지됩니다.' : '목록을 다시 확인하세요.')
        }}>숨기기</button>
      </div>)}
    </form>
  </details>
}
