import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'
import type { CustomTheme } from '../data/customThemes'
import { StudioPhoto } from './StudioPhoto'
import type { QueueStatus } from './generationQueue'
import { publicationIssues, type Board, type Product, type Workspace } from './model'
import { moodboardApproved, supplierRows } from './moodboard'

type Common = { doc: Workspace; pool: Product[]; openBoard: (id: string, tab?: number) => void }
const draftId = (b: Board) => 'studio' + b.id.replace(/-/g, '').slice(0, 30)
const cover = (b: Board, pool: Product[]) => b.assets.find((a) => a.kind === 'render' && a.approved)?.url || pool.find((p) => b.pieces.some((x) => x.id === p.id) && p.image)?.image
const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('he-IL') : '')

/** Every board in one place, by where it stands: in work, waiting on the site as a hidden draft, or live. */
export function Collections({ doc, pool, openBoard, themes }: Common & { themes: CustomTheme[] }) {
  const stateOf = (b: Board) => (!b.draft ? 'work' : themes.some((t) => t.id === draftId(b) && !t.hidden) ? 'live' : 'draft')
  const groups = [
    ['work', 'טיוטות בעבודה', 'עדיין רק בסטודיו.'],
    ['draft', 'ממתינות לפרסום', 'הועברו לאתר כטיוטה מוסתרת. הלקוחות לא רואים אותן.'],
    ['live', 'קולקציות באתר', 'מפורסמות ומוצגות בשאלון.'],
  ] as const
  return (
    <>
      <h3>הקולקציות שלי</h3>
      {groups.map(([state, title, note]) => {
        const boards = doc.boards.filter((b) => stateOf(b) === state)
        return (
          <section key={state} className="db-block" data-collections={state}>
            <h3>{title} · {boards.length}</h3>
            <p>{note}</p>
            <div className="db-collections">
              {boards.map((b) => (
                <button key={b.id} onClick={() => openBoard(b.id)}>
                  <StudioPhoto src={cover(b, pool)} alt="" />
                  <strong dir="auto">{b.name}</strong>
                  <small>{[b.topic, b.style, 'גיל ' + b.age, b.pieces.length + ' פריטים', date(b.draftAt || b.createdAt)].filter(Boolean).join(' · ')}</small>
                </button>
              ))}
            </div>
          </section>
        )
      })}
    </>
  )
}

/** Where the library's products come from, and what is missing for each supplier. */
export function Suppliers({ pool }: { pool: Product[] }) {
  const rows = supplierRows(pool)
  return (
    <>
      <h3>מקורות וספקים</h3>
      <p>לפי המוצרים שבספרייה, בלי מוצרים שנדחו. ייבוא של קטלוג ספק נמצא ב״סינון״, תחת ״חיפוש AI״.</p>
      {!rows.length && <p>עדיין אין מוצרים בספרייה.</p>}
      <div className="db-table">
        <table>
          <thead><tr><th>ספק</th><th>מאושרים</th><th>ממתינים</th><th>בלי מחיר</th><th>בלי קישור</th><th>הבדיקה הישנה ביותר</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} data-supplier={r.name}>
                <th scope="row"><bdi>{r.name}</bdi>{r.sources.length > 0 && <small>{r.sources.slice(0, 2).join(' · ')}</small>}</th>
                <td>{r.approved}</td><td>{r.waiting}</td><td>{r.noPrice}</td><td>{r.noLink}</td><td>{date(r.checked) || 'לא נבדק'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** Production control: what every collection has and what still stops it, with the jobs waiting on the server. */
export function Control({ doc, pool, openBoard }: Common) {
  const [queue, setQueue] = useState<QueueStatus | null>(null)
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    apiFetch<QueueStatus>('/api/admin/studio/queue').then((q) => active && setQueue(q)).catch((e) => active && fail(e instanceof Error ? e.message : String(e)))
    return () => { active = false }
  }, [])
  const jobs = queue?.jobs || []
  const count = (s: string) => jobs.filter((j) => j.status === s).length
  const mark = (ok: boolean) => (ok ? '✓' : '—')
  return (
    <>
      <h3>הפקה ובקרה</h3>
      <p>{error ? 'תור ההפקה לא נטען: ' + error : queue ? `בתור ההפקה: ${count('queued')} ממתינות, ${count('running')} בעבודה, ${count('failed')} נכשלו.` : 'טוען את תור ההפקה…'}</p>
      <div className="db-table">
        <table>
          <thead><tr><th>קולקציה</th><th>מודבורד</th><th>הדמיה</th><th>זוויות</th><th>טיזר</th><th>טיוטה באתר</th><th>מה חסר</th></tr></thead>
          <tbody>
            {doc.boards.map((b) => {
              const has = (kind: string) => b.assets.filter((a) => a.kind === kind && a.approved)
              const angles = new Set(has('angle').map((a, i) => a.angle || i + 1)).size
              const issues = b.pieces.length ? publicationIssues(b, pool) : ['אין פריטים בלוח']
              return (
                <tr key={b.id} data-control={b.id}>
                  <th scope="row"><button onClick={() => openBoard(b.id, 4)}>{b.name}</button></th>
                  <td>{mark(moodboardApproved(b))}</td><td>{mark(!!has('render').length)}</td><td><bdi dir="ltr">{Math.min(3, angles)}/3</bdi></td><td>{mark(!!has('teaser').length)}</td><td>{mark(!!b.draft)}</td>
                  <td className="db-issues">{issues.length ? issues.slice(0, 3).join(' · ') + (issues.length > 3 ? ' ועוד ' + (issues.length - 3) : '') : 'הפריטים והחלופות מוכנים'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
