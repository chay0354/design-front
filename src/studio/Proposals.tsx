import { useRef, useState } from 'react'
import { Check, Heart, X } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { StudioPhoto } from './StudioPhoto'
import { AUDIENCE, STYLE_HE, boardFromProposal, withBoard, type Curation, type Proposal, type ProposalStatus } from './curation'
import type { Product, Workspace } from './model'

const LISTS: [ProposalStatus, string][] = [['waiting', 'לאישור'], ['maybe', 'אולי'], ['approved', 'אהבת'], ['rejected', 'לא אהבת']]
const REASONS = ['לא בסגנון', 'לא לגיל', 'הצבעים', 'המוצרים', 'כל הכיוון']

/** Whole collections the studio prepared: one card, one decision. Yes makes the same record a draft in the builder. */
export function Proposals({ state, busy, send, pool, doc, change, roomWidth, openBoard }: {
  state: Curation; busy: boolean; send: (to: string, body?: object) => Promise<boolean>
  pool: Product[]; doc: Workspace; change: (d: Workspace) => void; roomWidth: number; openBoard: (id: string) => void
}) {
  const { colorScales } = useData()
  const [list, show] = useState<ProposalStatus>('waiting')
  const [last, remember] = useState<{ p: Proposal; to: ProposalStatus }>()
  const [names, rename] = useState<{ id: string; name: string; nameEn: string }>()
  const [offset, move] = useState(0)
  const start = useRef(0)
  const product = (id: string) => pool.find((x) => x.id === id && x.status !== 'rejected')
  const rows = state.proposals.filter((p) => p.status === list)
  const p = rows[0]
  const scale = colorScales.find((c) => c.id === p?.scale)
  const edited = p && names?.id === p.id ? names : undefined
  const parts = p ? Object.values(p.items).map((ids) => ids.map(product).filter((x): x is Product => !!x)).filter((x) => x.length) : []
  const waiting = parts.flat().filter((x) => x.status !== 'approved').length

  async function decide(target: Proposal, to: ProposalStatus, reason = '') {
    const named = edited && target.id === edited.id ? { ...target, name: edited.name.trim() || target.name, nameEn: edited.nameEn.trim() || target.nameEn } : target
    if (!(await send('/proposals/' + target.id, { decision: to, reason, name: named.name, nameEn: named.nameEn }))) return
    if (to === 'approved') change(withBoard(doc, boardFromProposal(named, roomWidth, (id) => !!product(id))))
    remember({ p: named, to })
  }
  async function undo() {
    if (!last) return
    const back = last.p.status === last.to ? 'waiting' : last.p.status
    if (!(await send('/proposals/' + last.p.id, { decision: back }))) return
    if (last.to === 'approved') change({ ...doc, boards: doc.boards.filter((b) => b.id !== last.p.id || !!b.draft || b.assets.length > 0) })
    remember(undefined)
  }
  return (
    <section data-proposals>
      <div className="db-states">{LISTS.map(([k, label]) => <button key={k} aria-pressed={list === k} onClick={() => { show(k); remember(undefined) }}>{label} <span>{state.proposals.filter((x) => x.status === k).length}</span></button>)}</div>
      {last && (
        <div className="st-undo-bar" role="status">
          <span>״{last.p.name}״ {last.to === 'approved' ? 'אהבת. נפתחה כטיוטה בבילדר, והסטודיו ילמד מזה. היא לא מפורסמת.' : last.to === 'maybe' ? 'נשמרה באולי.' : last.to === 'rejected' ? 'לא אהבת. לא תוצע שוב, והסטודיו ילמד מזה.' : 'חזרה לתור.'}</span>
          {last.to === 'approved' && <button onClick={() => openBoard(last.p.id)}>פתיחה בבילדר</button>}
          <button disabled={busy} onClick={() => void undo()}>בטל</button>
          {last.to === 'rejected' && <div className="st-reasons"><small>אפשר להוסיף סיבה:</small>{REASONS.map((r) => <button key={r} disabled={busy} onClick={() => { const q = last.p; void send('/proposals/' + q.id, { decision: 'rejected', reason: r }).then(() => remember(undefined)) }}>{r}</button>)}</div>}
        </div>
      )}
      {!p ? (
        <div className="db-empty"><h3>{list === 'waiting' ? 'אין כרגע קולקציה שממתינה' : 'הרשימה ריקה'}</h3>{list === 'waiting' && <p>{state.status === 'running' ? 'הסטודיו עובד עכשיו. קולקציה חדשה תופיע כאן כשיימצאו לה מספיק מוצרים טובים.' : 'אפשר להפעיל את העבודה העצמאית למעלה.'}</p>}</div>
      ) : list === 'waiting' ? (
        <article className="st-proposal" key={p.id} data-proposal={p.id}>
          <div
            className="st-collage" style={{ transform: `translateX(${offset}px) rotate(${offset / 40}deg)` }}
            onPointerDown={(e) => { start.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.clientX - start.current) }}
            onPointerCancel={() => move(0)}
            onPointerUp={(e) => { const dx = e.clientX - start.current; move(0); if (Math.abs(dx) > 72 && !busy) void decide(p, dx > 0 ? 'approved' : 'rejected') }}
          >
            {parts.slice(0, 9).map(([x]) => <StudioPhoto key={x.id} src={x.image} alt={x.title} />)}
            {scale && <span className="st-strip" aria-hidden>{scale.colors.slice(0, 6).map((c) => <i key={c.hex} style={{ background: c.hex }} />)}</span>}
            {Math.abs(offset) > 55 && <strong>{offset > 0 ? 'אוהבת' : 'לא אוהבת'}</strong>}
          </div>
          <div className="st-proposal-info">
            <h3>{edited?.name ?? p.name} <bdi dir="ltr" lang="en">{edited?.nameEn ?? p.nameEn}</bdi></h3>
            <p className="db-meta">{[p.topic, STYLE_HE[p.style] || p.style, 'גיל ' + p.age, AUDIENCE[p.gender], scale?.name].filter(Boolean).join(' · ')}</p>
            <p className="db-meta">בחרי אם את אוהבת את הקולקציה. הסטודיו לומד מזה מה להציע אחר כך.</p>
            <div className="db-row actions">
              <button className="dark" disabled={busy} onClick={() => void decide(p, 'approved')}><Check size={18} />אוהבת</button>
              <button disabled={busy} onClick={() => void decide(p, 'maybe')}><Heart size={16} />אולי</button>
              <button disabled={busy} onClick={() => void decide(p, 'rejected')}><X size={18} />לא אוהבת</button>
            </div>
            <p>{p.story}</p>
            <p className="db-meta">{parts.flat().length} מוצרים אמיתיים{waiting ? `, ${waiting} מהם עוד ממתינים לאישור שלך במוצרים` : ''}. הצעת קונספט, עוד בלי הדמיה.{p.missing.length ? ' חסר: ' + p.missing.map((m) => m.name).join(', ') + '.' : ''}</p>
            <details>
              <summary>פירוט ועריכה</summary>
              <div className="st-fields two">
                <label>שם בעברית<input value={edited?.name ?? p.name} onChange={(e) => rename({ id: p.id, nameEn: edited?.nameEn ?? p.nameEn, name: e.target.value })} /></label>
                <label>שם באנגלית<input dir="ltr" value={edited?.nameEn ?? p.nameEn} onChange={(e) => rename({ id: p.id, name: edited?.name ?? p.name, nameEn: e.target.value })} /></label>
              </div>
              {p.materials && <p>חומרים: {p.materials.join(', ')}</p>}
              <ul className="st-proposal-items">
                {parts.flatMap((ids) => ids.map((x, i) => (
                  <li key={x.id}><StudioPhoto src={x.image} alt="" /><a href={x.url} target="_blank" rel="noreferrer">{x.title}</a><small>{[x.price, i ? 'חלופה' : '', x.status === 'approved' ? 'מאושר' : 'מועמד'].filter(Boolean).join(' · ')}</small></li>
                )))}
              </ul>
            </details>
          </div>
        </article>
      ) : (
        <ul className="st-proposal-list">
          {rows.map((x) => (
            <li key={x.id}>
              <StudioPhoto src={Object.values(x.items).flat().map((id) => pool.find((y) => y.id === id)?.image).find(Boolean)} alt="" />
              <span><strong>{x.name}</strong> <bdi dir="ltr">{x.nameEn}</bdi><small>{[x.topic, 'גיל ' + x.age, AUDIENCE[x.gender]].join(' · ')}</small></span>
              {list === 'approved' ? <button onClick={() => openBoard(x.id)}>פתיחה בבילדר</button> : <button disabled={busy} onClick={() => void decide(x, 'waiting')}>החזרה לתור</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
