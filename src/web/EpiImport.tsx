import React,{useState} from 'react'
import type {Dashboard,EpiLesson} from '../shared/model.ts'
import {Popup} from './Popup.tsx'
import {DateField} from './PlanForm.tsx'

export function EpiImport({view,close,busy,submit,remember}:{
  view:Dashboard;close:()=>void;busy:boolean;submit:(body:object)=>Promise<boolean>;remember:(url:string)=>void
}) {
  const [url,setUrl]=useState(view.epiUrl||'')
  const [lesson,setLesson]=useState<EpiLesson>()
  const [day,setDay]=useState('')
  const [points,setPoints]=useState('10')
  const [material,setMaterial]=useState(0)
  const [checked,setChecked]=useState<string[]>([])
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const child=view.accounts.find(a=>a.id===view.childId)
  async function load(month?:string,date?:string) {
    setLoading(true)
    setError('')
    try {
      const response=await fetch('/api/epi',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({url:url.trim(),month,day:date}),signal:AbortSignal.timeout(65000)})
      if(!response.ok) {
        setError(response.status===400?'에피영어 리더스A 노션 공유 주소를 확인해 주세요.':
          response.status===429?'이미 가져오는 중입니다. 잠시 후 다시 시도해 주세요.':
          '숙제를 읽지 못했습니다. 노션 공개 상태와 수업일을 확인해 주세요.')
        return
      }
      const next:EpiLesson=await response.json()
      remember(url.trim())
      setLesson(next)
      setDay(next.day)
      setChecked(next.titles.filter(t=>t.length<=100&&!/검사|대상|[가-힣]{2,4}\s*,\s*[가-힣]{2,4}/.test(t)))
    } catch { setError('연결을 확인하고 다시 시도해 주세요.') }
    finally { setLoading(false) }
  }
  function reason(title:string) {
    const source=view.epiTasks?.find(t=>t.lesson===lesson?.day&&t.title===title)
    const same=(t:{title:string;day:string;id:number})=>t.id===source?.task||(t.day===day&&t.title===title)
    if(view.deleted.some(same)) return '삭제함에 있음'
    const task=view.tasks.find(same)
    if(task) return task.day+' 등록됨'
    return title.length>100?'100자 초과 · 별도 등록 필요':''
  }
  const titles=checked.filter(t=>!reason(t))
  return <Popup title="에피영어숙제가져오기" close={close}>
    <form className="epi" onSubmit={async e=>{
      e.preventDefault()
      if(!lesson||!titles.length||busy||loading) return
      const ok=await submit({titles,days:[day],points:Number(points),materialId:material||null,epiLesson:lesson.day})
      if(ok) close()
      else setError('등록하지 못했습니다. 중복 여부를 확인하고 다시 시도해 주세요.')
    }}>
      <fieldset disabled={loading||busy}>
        <label>노션 공유 주소<input type="url" placeholder="https://app.notion.com/…" value={url}
          onChange={e=>{setUrl(e.target.value);setLesson(undefined);setError('')}}/></label>
        <button type="button" disabled={!url.trim()} onClick={()=>load()}>{loading?'숙제를 읽고 있습니다…':'가져오기'}</button>
        {error&&<p role="alert">{error}</p>}
        {lesson&&<>
          <div className="epiDates">
            <label>수업 월<select value={lesson.month} onChange={e=>load(e.target.value)}>
              {lesson.months.map(m=><option key={m} value={m}>{m.split('(')[0]}</option>)}
            </select></label>
            <label>수업일<select value={lesson.day} onChange={e=>load(lesson.month,e.target.value)}>
              {lesson.days.map(d=><option key={d}>{d}</option>)}
            </select></label>
          </div>
          {lesson.notices.map((n,i)=><p className="epiNotice" key={i}>{n}</p>)}
          <DateField label="학습일" value={day} set={setDay}/>
          <strong>{child?.name} · 숙제 {lesson.titles.length}개</strong>
          <p>학생별 대상과 검사일을 확인해 주세요. 중복 과제는 자동 제외됩니다.</p>
          {lesson.titles.map(t=>{
            const why=reason(t)
            return <label key={t} className="epiItem">
              <input type="checkbox" disabled={!!why} checked={!why&&checked.includes(t)}
                onChange={e=>setChecked(e.target.checked?[...checked,t]:checked.filter(x=>x!==t))}/>
              <span>{t}{why&&<small>{why}</small>}</span>
            </label>
          })}
          <label>과목 · 교재<select value={material} onChange={e=>setMaterial(Number(e.target.value))}>
            <option value={0}>선택 안 함</option>
            {view.materials.map(m=><option key={m.id} value={m.id}>{[m.subject,m.book].filter(Boolean).join(' · ')}</option>)}
          </select></label>
          <label>과제당 포인트<input type="number" min="1" required value={points} onChange={e=>setPoints(e.target.value)}/></label>
          <button disabled={!titles.length||titles.length>30}>{titles.length}개 과제 등록</button>
        </>}
      </fieldset>
    </form>
  </Popup>
}
