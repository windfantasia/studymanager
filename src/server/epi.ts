import { chromium, type Locator } from 'playwright'
import { sevenDays } from '../shared/calendar.ts'

const pageId=process.env.EPI_PAGE_ID || ''
export const epiUrl='https://app.notion.com/p/CLASS-A-ASSIGNMENTS-'+pageId

// Never navigate the server browser to a user-controlled destination.
export function isEpiUrl(value: unknown): value is string {
  if(!/^[a-f0-9]{32}$/.test(pageId)||typeof value!=='string'||value.length>512) return false
  try {
    const u=new URL(value)
    return u.origin==='https://app.notion.com' && !u.username && !u.password &&
      u.pathname==='/p/CLASS-A-ASSIGNMENTS-'+pageId
  } catch { return false }
}

export function lessonDate(year:string,label:string) {
  const match=label.match(/^(\d{1,2})\s*\/\s*(\d{1,2})(?:\D|$)/)
  if(!match) return ''
  const day=[year,...match.slice(1).map(n=>n.padStart(2,'0'))].join('-')
  return sevenDays(day).length ? day : ''
}

export function parseLesson(lines:string[]) {
  const notices:string[]=[], titles=new Set<string>()
  let group=''
  for(const raw of lines) {
    const text=raw.replace(/^[•▪▫◦\s]+/u,'').replace(/\s+/g,' ').trim()
    if(!text) continue
    if(/^[<※🔔]|^공지|마켓데이|휴강|숙제\s*검사와/u.test(text)) {
      notices.push(text)
      group=''
    } else if(/^(2000\s*words|diary of a pug|팝송|BBC\s*\/\s*네셔널)$/i.test(text)) {
      group=text
    } else if(group==='팝송' && /^\d+번/.test(text) && [...titles].at(-1)?.startsWith('팝송 · ')) {
      const last=[...titles].at(-1)!
      titles.delete(last)
      titles.add(last+' '+text)
    } else {
      titles.add(group ? group+' · '+text : text)
    }
  }
  return {notices,titles:[...titles]}
}

async function expand(label:Locator) {
  const block=label.locator('xpath=ancestor::*[contains(@class,"notion-toggle-block")][1]')
  const button=block.getByRole('button').first()
  if(await button.getAttribute('aria-expanded')!=='true') await button.click()
  return block
}

export async function fetchLesson(month?:string,day?:string) {
  const browser=await chromium.launch({headless:true,timeout:12000})
  const timer=setTimeout(()=>void browser.close(),45000)
  try {
    const page=await browser.newPage({locale:'ko-KR',serviceWorkers:'block'})
    page.setDefaultTimeout(10000)
    await page.route('**/*',route=>{
      const u=new URL(route.request().url())
      const allowed=u.protocol==='https:' && /(^|\.)notion\.(com|so|site)$/.test(u.hostname)
      return allowed && !['image','media','font'].includes(route.request().resourceType())
        ? route.continue() : route.abort()
    })
    await page.goto(epiUrl,{waitUntil:'domcontentloaded'})
    const main=page.getByRole('main')
    await main.getByText('과제안내',{exact:true}).waitFor()
    const labels=async (scope:Locator)=>(await scope.innerText()).split('\n').map(s=>s.trim()).filter(Boolean)
    // Notion loads the remaining months as the first chunk scrolls into view.
    for(let i=0;i<6;i++) {
      const toggles=main.locator('.notion-toggle-block')
      const count=await toggles.count()
      await toggles.last().scrollIntoViewIfNeeded()
      if((await labels(main)).some(s=>/^12월(?:\(|$)/.test(s))) break
      if(!await toggles.nth(count).waitFor({state:'attached',timeout:1800}).then(()=>true,()=>false)) break
    }
    const rows=await labels(main)
    const year=rows.findLast(s=>/^20\d\d년$/.test(s))?.slice(0,4)
    if(!year) throw Error('year')
    const months=rows.filter(s=>/^\d{1,2}월(?:\(|$)/.test(s))
    const current=month||months.at(-1)
    if(!current||!months.includes(current)) throw Error('month')
    const section=await expand(main.getByText(current,{exact:true}))
    await section.getByText(/^\d{1,2}\/\d{1,2}/).first().waitFor()
    const dates=(await labels(section)).map(label=>({label,date:lessonDate(year,label)})).filter(x=>x.date)
    const selected=day ? dates.find(x=>x.date===day) : dates.at(-1)
    if(!selected) throw Error('date')
    const lesson=await expand(section.getByText(selected.label,{exact:true}))
    await lesson.locator('.notion-text-block, .notion-bulleted_list-block').first().waitFor()
    const lines=(await labels(lesson)).slice(1)
    const result=parseLesson(lines)
    if(!result.titles.length&&!result.notices.length) throw Error('empty')
    return {...result,months,month:current,days:dates.map(x=>x.date),day:selected.date}
  } finally {
    clearTimeout(timer)
    await browser.close()
  }
}
