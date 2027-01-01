import { useState } from 'react'
import { apiFetch } from '../utils/backend'
import { PACKAGE_AGE_GROUPS } from '../data/packageCatalog'
import { AUDIENCE, type Curation, type CurationSettings } from './curation'

const time = (at?: string | null) => (at ? new Date(at).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')
const STATUS: Record<Curation['status'], string> = { idle: 'עדיין לא הופעל', running: 'עובד עכשיו ברקע', paused: 'מושהה', stopped: 'נעצר', done: 'סיים את הריצה' }

/** Where the background work stands, in real numbers, with its controls. It runs on the server, also when this screen is closed. */
export function Engine({ state, busy, error, send }: { state: Curation; busy: boolean; error: string; send: (to: string, body?: object) => Promise<boolean> }) {
  const [draft, edit] = useState<Partial<CurationSettings>>({})
  const [pilot,setPilot]=useState<{version:string;aiCalls:number;results:{slot:string;phrase:string;found:number;aiFailed:string;assessments:NonNullable<Curation['assessments']>}[]}>()
  const [pilotBusy,setPilotBusy]=useState(false)
  const [pilotError,setPilotError]=useState('')
  const runPilot=async()=>{if(!confirm('מדגם נפרד של עד 3 בדיקות AI בתשלום. לא ישתנה מידע קיים. להפעיל?'))return;setPilotBusy(true);setPilotError('');try{setPilot(await apiFetch('/api/admin/studio/curation/pilot',{body:{confirmVisualCost:true}}) as NonNullable<typeof pilot>)}catch(e){setPilotError(e instanceof Error?e.message:'בדיקת איכות נכשלה')}finally{setPilotBusy(false)}}
  const s = { ...state.settings, ...draft }
  const run = state.run
  const live = state.status === 'running'
  const start = async () => { if(s.aiCalls>0&&!confirm('הפעלת עד '+s.aiCalls+' בדיקות AI '+(s.recurrence==='daily'?'בכל ריצה יומית':'בריצה זו')+' עשויה להיות כרוכה בתשלום. לאשר?'))return; if (await send('/start', {...s,confirmVisualCost:s.aiCalls>0,confirmRecurringCost:s.recurrence==='daily'&&s.aiCalls>0})) { edit({}); void send('/run') } }
  return (
    <section className="st-engine" data-engine={state.status} aria-label="העבודה העצמאית של הסטודיו">
      <div className="st-head">
        <h3><i aria-hidden />{STATUS[state.status]}</h3>
        <div className="db-row">
          {live ? <button disabled={busy} onClick={() => void send('/pause')}>השהיה</button> : <button className="dark" disabled={busy || !state.connections.aliexpress} onClick={() => void start()}>{state.status === 'paused' ? 'המשך' : 'הפעלה ל־' + s.hours + ' שעות'}</button>}
          {(live || state.status === 'paused') && <button disabled={busy} onClick={() => { if (confirm('לעצור את הריצה? כל מה שנמצא נשאר בתור.')) void send('/stop') }}>עצירה</button>}
        </div>
      </div>
      {run && (
        <p>
          {live ? `מ־${time(run.startedAt)} עד ${time(run.endsAt)}. ${state.current ? 'עכשיו: ' + state.current.topic + ' · ' + state.current.age + '.' : ''}` : `הריצה האחרונה התחילה ב־${time(run.startedAt)}.`}
          {run.lastTickAt ? ' פעולה אחרונה: ' + time(run.lastTickAt) + '.' : ''}
        </p>
      )}
      {run && <dl>{([['נמצאו', run.found], ['סוננו', run.filtered], ['כבר מוכרים', run.known], ['נוספו לתור', run.added], ['גופי תאורה', run.lighting], ['קולקציות', run.collections]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="st-conn" data-connections>
        <span data-ok={state.connections.aliexpress}>AliExpress: {state.connections.aliexpress ? 'מחובר' : 'לא מחובר'}</span>
        <span data-ok={state.connections.ai}>AI: {state.connections.ai ? 'מחובר' : 'לא מחובר'}</span>
        {state.connections.scraping && (() => {
          const sc = state.connections.scraping
          const label = sc.state === 'ok'
            ? `ScrapingBee: נותרו ${sc.remaining ?? 0}${sc.max ? '/' + sc.max : ''} קרדיטים`
            : sc.state === 'no_credits'
              ? `ScrapingBee: נגמרו הקרדיטים (0${sc.max ? '/' + sc.max : ''})`
              : sc.state === 'invalid_key' ? 'ScrapingBee: מפתח לא תקין'
              : sc.state === 'not_configured' ? 'ScrapingBee: לא מוגדר'
              : 'ScrapingBee: לא זמין כרגע'
          return <span data-ok={sc.state === 'ok'}>{label}</span>
        })()}
      </div>
      {!state.connections.aliexpress && !state.blockers.some((b) => b.code === 'keys') && <p role="alert">חיבור AliExpress חסר בשרת, ולכן אין איתור מוצרים.</p>}
      {state.blockers.map((b) => <p role="alert" className="st-alert" key={b.code}>{b.text}</p>)}
      {error && <p role="alert" className="st-alert">{error}</p>}
      {live&&run&&!run.visualApproved&&s.aiCalls>0&&<button disabled={busy} onClick={()=>{if(confirm('לאשר עד '+s.aiCalls+' בדיקות AI בתשלום '+(s.recurrence==='daily'?'בכל ריצה יומית':'בריצה זו')+'?'))void send('/authorize',{confirmVisualCost:true,confirmRecurringCost:s.recurrence==='daily'})}}>אישור בדיקה חזותית לריצה</button>}
      {state.profile&&<p>בסיס עיצובי {state.profile.version} · סף {state.profile.qualityThreshold}/10 · המשוב מצטרף לבסיס המותג.</p>}
      {!!state.assessments?.length&&<details><summary>מדגם איכות ואימות · {state.assessments.length}</summary><div className="st-assessment">{state.assessments.map((a,i)=><article key={a.productId+i}>{a.image&&<img src={a.image} alt="" loading="lazy"/>}<span><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a><small>{a.topic} · {a.score===null?'ללא דירוג חזותי':a.score+'/10'} · {a.state==='qualified'?'מועמד איכותי':a.state==='rejected'?'נפסל':'דורש אימות'}{a.reasons.length?' · '+a.reasons.join(', '):''}</small></span></article>)}</div></details>}
      <details>
        <summary>הגדרות ויומן הריצה</summary>
        <button disabled={pilotBusy||!state.connections.ai||!state.connections.aliexpress} onClick={()=>void runPilot()}>{pilotBusy?'בודק מדגם…':'בדיקת מדגם DNA ללא שינוי קולקציות'}</button>
        {pilotError&&<p role="alert">{pilotError}</p>}
        {pilot&&<div data-dna-pilot><p>{pilot.version} · {pilot.aiCalls} בדיקות חזותיות</p>{pilot.results.map(r=><section key={r.slot}><strong>{r.phrase} · נמצאו {r.found}</strong>{r.aiFailed&&<p role="alert">{r.aiFailed}</p>}<div className="st-assessment">{r.assessments.map((a,i)=><article key={a.productId+i}>{a.image&&<img src={a.image} alt=""/>}<span><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a><small>{a.score??'ללא ציון'} · {a.state} · {a.reasons.join(', ')}</small></span></article>)}</div></section>)}</div>}
        <div className="st-fields">
          <label>משך הריצה<select value={s.hours} onChange={(e) => edit({ ...draft, hours: +e.target.value })}>{[1, 3, 6, 8, 12, 24].map((n) => <option key={n} value={n}>{n} שעות</option>)}</select></label>
          <label>תדירות<select value={s.recurrence} onChange={(e) => edit({ ...draft, recurrence: e.target.value as CurationSettings['recurrence'] })}><option value="daily">כל יום מחדש</option><option value="once">פעם אחת</option></select></label>
          <label>עדיפות<select value={s.gender} onChange={(e) => edit({ ...draft, gender: e.target.value as CurationSettings['gender'] })}>{Object.entries(AUDIENCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>גיל ראשון<select value={s.ages[0]} onChange={(e) => edit({ ...draft, ages: [e.target.value as CurationSettings['ages'][number], ...s.ages.filter((a) => a !== e.target.value)] })}>{PACKAGE_AGE_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
          <label>סף איכות (מתוך 10)<input type="number" min={7} max={10} value={s.qualityThreshold??8} onChange={e=>edit({...draft,qualityThreshold:+e.target.value})}/></label>
          <label>מקסימום בדיקות AI בתשלום לריצה<input type="number" min={0} max={1000} value={s.aiCalls} onChange={e=>edit({...draft,aiCalls:+e.target.value})}/></label>
          <label>עד כמה מוצרים בריצה<input type="number" min={5} max={400} value={s.maxProducts} onChange={(e) => edit({ ...draft, maxProducts: +e.target.value })} /></label>
        </div>
        {!!Object.keys(draft).length && <button disabled={busy} onClick={async () => { if (await send('/settings', draft)) edit({}) }}>שמירת ההגדרות</button>}
        <p>{state.connections.ai ? `בדיקת התמונות והתיוג נעשים ב־AI, עד ${s.aiCalls} בדיקות בריצה${run ? ` (עד עכשיו ${run.aiCalls})` : ''}.` : 'אין חיבור AI: תוצאות לא יוצגו כמועמדים איכותיים ללא בדיקה חזותית.'} שום דבר לא מתפרסם ולא נרכש לבד.</p>
        {state.profile&&<details><summary>מקורות וסטטוס</summary><ul>{state.profile.sources.map(x=><li key={x.name}>{x.name} · {x.role==='inspiration'?'השראה':x.role==='supplier'?'ספק':x.role==='brand'?'בסיס מותג':'קטלוג'} · {x.status==='defined'?'בסיס מוגדר':x.status==='connection_checked_at_runtime'?(state.connections.aliexpress?'חיבור מוגדר':'חסר חיבור'):'ממתין למקור מורשה'}</li>)}</ul></details>}
        <ul>{state.log.slice(0, 12).map((l) => <li key={l.at + l.text}><small>{time(l.at)}</small> {l.text}</li>)}</ul>
        {!!state.runs.length && <p>ריצות קודמות: {state.runs.slice(0, 5).map((r) => `${time(r.startedAt)}–${time(r.endedAt)}: ${r.added} מוצרים, ${r.collections} קולקציות`).join(' · ')}</p>}
      </details>
    </section>
  )
}
