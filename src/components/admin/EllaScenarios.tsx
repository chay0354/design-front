import { useRef, useState } from 'react'
import { apiFetch } from '../../utils/backend'
import { Badge, primaryButton, secondaryButton } from './shared'

interface Scenario { id: string; priority: string; given: string; ask: string; expected: string }
interface Result { status?: 'PASS'|'FAIL'|'BLOCKED'; id: string; pass: boolean; reply: string; reason: string }
const KEY = 'pd-ella-scenarios-2026-12-30'
const saved = (): Record<string, Result> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const cell = (v: string) => `"${v.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`

/** The studio's acceptance scenarios against the real model. The check is automatic; the studio has the last word. */
export function EllaScenarios({ count }: { count: number }) {
  const [list, setList] = useState<Scenario[]>([])
  const [results, setResults] = useState(saved)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const go = useRef(false)
  const done = Object.values(results)
  const failed = done.filter((r) => !r.pass && r.status!=='BLOCKED')

  const start = async (which: 'P0' | 'all' | 'failed') => {
    if (!window.confirm(`להריץ את כל התרחישים שעוד לא נבדקו? כל תרחיש הוא שתי פניות ל־AI בתשלום, וההרצה נמשכת זמן רב. אפשר לעצור ולהמשיך.`)) return
    setError('')
    setRunning(true)
    go.current = true
    try {
      const all = list.length ? list : (await apiFetch<{ scenarios: Scenario[] }>('/api/ella/scenarios')).scenarios
      setList(all)
      const queue = all.filter((s) => (which === 'failed' ? results[s.id]?.pass === false && results[s.id]?.status!=='BLOCKED' : !results[s.id] && (which === 'all' || s.priority === 'P0')))
      const worker = async () => {
        while (go.current && queue.length) {
          const next = queue.shift()!
          const result = await apiFetch<Result>(`/api/ella/scenarios/${next.id}`, { body: {} })
          setResults((r) => { const now = { ...r, [next.id]: result }; try { localStorage.setItem(KEY, JSON.stringify(now)) } catch { /* kept on screen only */ } return now })
        }
      }
      await Promise.all([worker(), worker(), worker()])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההרצה נעצרה')
    } finally {
      go.current = false
      setRunning(false)
    }
  }
  const load = async () => { if (!list.length) try { setList((await apiFetch<{ scenarios: Scenario[] }>('/api/ella/scenarios')).scenarios) } catch { setError('התרחישים לא נטענו') } }
  const download = () => {
    const rows = list.map((s) => { const r = results[s.id]; return [s.id, s.priority, s.ask, s.expected, r ? (r.status==='BLOCKED'?'חסום':r.pass ? 'עבר' : 'לבדיקה') : 'לא הורץ', r?.reply ?? '', r?.reason ?? ''].map(cell).join(',') })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + ['מזהה,עדיפות,שאלה,ציפייה,תוצאה,תשובה,הסבר', ...rows].join('\n')], { type: 'text/csv' }))
    a.download = 'ella-scenarios.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <details className="mt-4 border border-[#E8DED2] px-3" data-ella-scenarios onToggle={(e) => { if (e.currentTarget.open) void load() }}>
      <summary className="flex min-h-[48px] cursor-pointer items-center gap-2 text-sm">
        <span className="flex-1">תרחישי הבדיקה של הסטודיו</span>
        <span className="text-[#6F6A64]">{done.filter(r=>r.status!=='BLOCKED').length} מתוך {count} נבדקו · {done.filter(r=>r.status==='BLOCKED').length} חסומים · {failed.length} לבדיקה</span>
      </summary>
      <p className="text-sm text-[#6F6A64]">כל שאלה נשלחת ל־Ella האמיתית על חדר בדיקה, ובדיקה אוטומטית משווה את התשובה לציפייה שלכם. ההחלטה הסופית שלכם. מריצים שוב אחרי שינוי בידע. התוצאות נשמרות בדפדפן הזה.</p>
      <div className="my-3 flex flex-wrap gap-2">
        {running
          ? <button type="button" className={secondaryButton} onClick={() => { go.current = false }}>עצירה</button>
          : <>
              <button type="button" className={primaryButton} onClick={() => void start('P0')}>הרצת התרחישים הקריטיים</button>
              <button type="button" className={secondaryButton} onClick={() => void start('all')}>הרצת כל השאר</button>
              {failed.length > 0 && <button type="button" className={secondaryButton} onClick={() => void start('failed')}>הרצה חוזרת של מה שלא עבר</button>}
              {done.length > 0 && <button type="button" className={secondaryButton} disabled={!list.length} onClick={download}>הורדת התוצאות</button>}
              {done.length > 0 && <button type="button" className={secondaryButton} onClick={() => { if (window.confirm('לאפס את התוצאות ולהתחיל מחדש?')) { setResults({}); localStorage.removeItem(KEY) } }}>איפוס התוצאות</button>}
            </>}
      </div>
      {running && <p role="status" className="text-sm">מריצים…</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="divide-y divide-[#E8DED2]">
        {list.filter((s) => results[s.id]).sort((a, b) => Number(results[a.id].pass) - Number(results[b.id].pass)).map((s) => (
          <details key={s.id} className="py-1 text-sm">
            <summary className="flex min-h-[44px] cursor-pointer items-center gap-2"><span className="flex-1">{s.ask}</span><Badge tone={results[s.id].pass ? 'ok' : 'warn'}>{results[s.id].status==='BLOCKED'?'חסום':results[s.id].pass ? 'עבר' : 'לבדיקה'}</Badge></summary>
            <p className="whitespace-pre-line"><b>התשובה: </b>{results[s.id].reply}</p>
            <p className="mt-1"><b>הציפייה: </b>{s.expected}</p>
            <p className="mt-1 mb-2"><b>הבדיקה: </b>{results[s.id].reason}</p>
          </details>
        ))}
      </div>
    </details>
  )
}
