import { useRef, useState } from 'react'
import { Check, Heart, X } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { ArtBoard } from './Moodboard'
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
  const [last, remember] = useState<{ p: Proposal; to: ProposalStatus; created?: ReturnType<typeof conceptBoard> }>()
  const [names, rename] = useState<{ id: string; name: string; nameEn: string }>()
  const [selected,selectProposal]=useState('')
  const [offset, move] = useState(0)
  const start = useRef(0)
  const product = (id: string) => pool.find((x) => x.id === id && x.status !== 'rejected')
  const rows = state.proposals.filter((p) => p.status === list)
  const p = rows.find(x=>x.id===selected)||rows[0]
  const scale = colorScales.find((c) => c.id === p?.scale)
  const edited = p && names?.id === p.id ? names : undefined
  const parts = p ? Object.values(p.items).map((ids) => ids.map(product).filter((x): x is Product => !!x)).filter((x) => x.length) : []
  const waiting = parts.flat().filter((x) => x.status !== 'approved').length
  function conceptBoard(target:Proposal){
    const b=boardFromProposal(target,roomWidth,id=>!!product(id))
    const palette=colorScales.find(c=>c.id===target.scale)?.colors.slice(0,6).map(c=>({hex:c.hex,name:c.name,from:'scale'}))||[]
    const materials=b.pieces.flatMap(x=>{const p=product(x.id);return p?.facts?.material&&p.image?[{id:p.id,name:p.facts.material,image:p.image,productId:p.id}]:[]})
    return {...b,palette,materials}
  }
  const preview=p?conceptBoard(p):null


  async function decide(target: Proposal, to: ProposalStatus, reason = '') {
    const named = edited && target.id === edited.id ? { ...target, name: edited.name.trim() || target.name, nameEn: edited.nameEn.trim() || target.nameEn } : target
    if (!(await send('/proposals/' + target.id, { decision: to, reason, name: named.name, nameEn: named.nameEn }))) return
    const created=to==='approved'&&!doc.boards.some(b=>b.id===target.id)?conceptBoard(named):undefined
    if(created)change(withBoard(doc,created))
    remember({p:named,to,created})
  }
  async function undo() {
    if (!last) return
    const back = last.p.status === last.to ? 'waiting' : last.p.status
    if (!(await send('/proposals/' + last.p.id, { decision: back }))) return
    if(last.created)change({...doc,boards:doc.boards.filter(b=>b.id!==last.p.id||JSON.stringify(b)!==JSON.stringify(last.created))})
    remember(undefined)
  }
  return (
    <section data-proposals>
      <div className="db-states">{LISTS.map(([k, label]) => <button key={k} aria-pressed={list === k} onClick={() => { show(k); selectProposal(''); remember(undefined) }}>{label} <span>{state.proposals.filter((x) => x.status === k).length}</span></button>)}</div>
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
          {rows.length>1&&<div className="st-proposal-picker" aria-label="כל ההצעות">{rows.map(x=><button key={x.id} aria-pressed={x.id===p.id} onClick={()=>selectProposal(x.id)}><StudioPhoto src={Object.values(x.items).flat().map(product).find(Boolean)?.image} alt=""/><span>{x.name}</span></button>)}</div>}
          <div className="st-proposal-info">
            <h3>{edited?.name ?? p.name} <bdi dir="ltr" lang="en">{edited?.nameEn ?? p.nameEn}</bdi></h3>
            <p className="db-meta">{[p.topic, STYLE_HE[p.style] || p.style, 'גיל ' + p.age, AUDIENCE[p.gender], scale?.name].filter(Boolean).join(' · ')}</p>
            <p className="db-meta">בחרי אם את אוהבת את הקולקציה. הסטודיו לומד מזה מה להציע אחר כך.</p>
            <div className="db-row actions">
              <button className="dark" disabled={busy} onClick={() => void decide(p, 'approved')}><Check size={18} />אוהבת</button>
              <button disabled={busy} onClick={() => void decide(p, 'maybe')}><Heart size={16} />אולי</button>
              <button disabled={busy} onClick={() => void decide(p, 'rejected')}><X size={18} />לא אוהבת</button>
            </div>
          {preview&&parts.length>0&&<ArtBoard b={preview} products={preview.pieces.flatMap(x=>product(x.id)||[])}/>}
          <div className="st-review-swipe" style={{transform:'translateX('+offset+'px)'}} onPointerDown={e=>{start.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e.clientX-start.current)}} onPointerCancel={()=>move(0)} onPointerUp={e=>{const dx=e.clientX-start.current;move(0);if(Math.abs(dx)>96&&!busy)void decide(p,dx>0?'approved':'rejected')}}>החליקי כאן להחלטה על הקונספט</div>
            <p>{p.story}</p>
            <p className="db-meta">{parts.flat().length} מוצרים אמיתיים{waiting ? `, ${waiting} מהם עוד ממתינים לאישור שלך במוצרים` : ''}. הצעת קונספט, לא חבילה מוכנה לפרסום. {p.partial?'טיוטה חלקית. ':''}{!p.dnaVersion?'הצעה ישנה – טרם עברה את בסיס DNA החדש. ':''}{p.missing.length ? ' חסר: ' + p.missing.map((m) => m.name).join(', ') + '.' : ''}</p>
            <details>
              <summary>פירוט ועריכה</summary>
              <div className="st-fields two">
                <label>שם בעברית<input value={edited?.name ?? p.name} onChange={(e) => rename({ id: p.id, nameEn: edited?.nameEn ?? p.nameEn, name: e.target.value })} /></label>
                <label>שם באנגלית<input dir="ltr" value={edited?.nameEn ?? p.nameEn} onChange={(e) => rename({ id: p.id, name: edited?.name ?? p.name, nameEn: e.target.value })} /></label>
              </div>
              {p.materials && <p>כיוון חומרי מוצע: {p.materials.join(', ')}. חומר מאומת מופיע במודבורד מתוך מפרט ותמונת המוצר.</p>}
              <ul className="st-proposal-items">
                {parts.flatMap((ids) => ids.map((x, i) => (
                  <li key={x.id}><StudioPhoto src={x.image} alt="" /><a href={x.url} target="_blank" rel="noreferrer">{x.title}</a><small>{[x.price, i ? 'חלופה' : '', x.status === 'approved' ? 'מאושר עיצובית' : 'מועמד', x.facts?.curationIssues||'', x.facts?.variantSize||x.size, x.facts?.skuId?'SKU '+x.facts.skuId:'SKU לא אומת'].filter(Boolean).join(' · ')}</small></li>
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
