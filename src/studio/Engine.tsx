import { useState } from 'react'
import { PACKAGE_AGE_GROUPS } from '../data/packageCatalog'
import { AUDIENCE, type Curation, type CurationSettings } from './curation'

const time = (at?: string | null) => (at ? new Date(at).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')
const STATUS: Record<Curation['status'], string> = { idle: 'עדיין לא הופעל', running: 'עובד עכשיו ברקע', paused: 'מושהה', stopped: 'נעצר', done: 'סיים את הריצה' }

/** Where the background work stands, in real numbers, with its controls. It runs on the server, also when this screen is closed. */
export function Engine({ state, busy, error, send }: { state: Curation; busy: boolean; error: string; send: (to: string, body?: object) => Promise<boolean> }) {
  const [draft, edit] = useState<Partial<CurationSettings>>({})
  const s = { ...state.settings, ...draft }
  const run = state.run
  const live = state.status === 'running'
  const start = async () => { if (await send('/start', s)) { edit({}); void send('/run') } }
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
      <details>
        <summary>הגדרות ויומן הריצה</summary>
        <div className="st-fields">
          <label>משך הריצה<select value={s.hours} onChange={(e) => edit({ ...draft, hours: +e.target.value })}>{[1, 3, 6, 8, 12, 24].map((n) => <option key={n} value={n}>{n} שעות</option>)}</select></label>
          <label>תדירות<select value={s.recurrence} onChange={(e) => edit({ ...draft, recurrence: e.target.value as CurationSettings['recurrence'] })}><option value="daily">כל יום מחדש</option><option value="once">פעם אחת</option></select></label>
          <label>עדיפות<select value={s.gender} onChange={(e) => edit({ ...draft, gender: e.target.value as CurationSettings['gender'] })}>{Object.entries(AUDIENCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>גיל ראשון<select value={s.ages[0]} onChange={(e) => edit({ ...draft, ages: [e.target.value as CurationSettings['ages'][number], ...s.ages.filter((a) => a !== e.target.value)] })}>{PACKAGE_AGE_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
          <label>עד כמה מוצרים בריצה<input type="number" min={5} max={400} value={s.maxProducts} onChange={(e) => edit({ ...draft, maxProducts: +e.target.value })} /></label>
        </div>
        {!!Object.keys(draft).length && <button disabled={busy} onClick={async () => { if (await send('/settings', draft)) edit({}) }}>שמירת ההגדרות</button>}
        <p>{state.connections.ai ? `בדיקת התמונות והתיוג נעשים ב־AI, עד ${s.aiCalls} בדיקות בריצה${run ? ` (עד עכשיו ${run.aiCalls})` : ''}.` : 'אין חיבור AI: הסינון לפי נתוני הספק בלבד.'} כל אוהבת או לא אוהבת מלמדת את הסטודיו מה להציע בפעם הבאה. שום דבר לא מתפרסם ולא נרכש לבד.</p>
        <ul>{state.log.slice(0, 12).map((l) => <li key={l.at + l.text}><small>{time(l.at)}</small> {l.text}</li>)}</ul>
        {!!state.runs.length && <p>ריצות קודמות: {state.runs.slice(0, 5).map((r) => `${time(r.startedAt)}–${time(r.endedAt)}: ${r.added} מוצרים, ${r.collections} קולקציות`).join(' · ')}</p>}
      </details>
    </section>
  )
}
