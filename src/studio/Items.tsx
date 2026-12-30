import { useState } from 'react'
import { Lock, Plus, X } from 'lucide-react'
import { placed } from './Canvas'
import { StudioPhoto } from './StudioPhoto'
import { categories, suggest, type Board, type Piece, type Product } from './model'

type Props = { b: Board; pool: Product[]; update: (v: Partial<Board>) => void; id: string; select: (id: string) => void; showAlternatives: () => void }

/** The items of the collection next to the moodboard: mark one to change it, X takes it out of this collection only. */
export function Items({ b, pool, update, id, select, showAlternatives }: Props) {
  const [filter, setFilter] = useState('')
  const [adding, setAdding] = useState(false)
  const [q, search] = useState('')
  const [suggestion, propose] = useState<Piece[]>([])
  const available = pool.filter((x) => x.status === 'approved' && !b.pieces.some((p) => p.id === x.id))
  const rows = b.pieces.map((p) => ({ p, item: pool.find((x) => x.id === p.id) }))
  const present = categories.filter((c) => rows.some((r) => r.item?.category === c))
  const shown = rows.filter((r) => !filter || r.item?.category === filter)
  const add = (productId: string) => { update({ pieces: [...b.pieces, placed(b, pool, productId)] }); select(productId) }
  const found = available.filter((p) => (p.title + p.tags + p.category).includes(q.trim()))
  return (
    <section className="st-card st-items" id="db-items" aria-label="הפריטים בקולקציה">
      <div className="st-head">
        <h3>הפריטים שלך</h3>
        <button aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={16} aria-hidden />הוספה</button>
      </div>
      <p>{rows.length ? 'לחיצה על פריט פותחת חלופות ופעולות. ה־X מסיר מהקולקציה, והמוצר נשאר בספרייה.' : 'כאן יופיעו הפריטים שבחרת.'}</p>
      {adding && (
        <div className="st-add" role="region" aria-label="הוספה מהספרייה">
          <input aria-label="חיפוש בספרייה" placeholder="חיפוש לפי שם או תגית" value={q} onChange={(e) => search(e.target.value)} />
          <div className="st-products">
            {found.map((p) => (
              <button key={p.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)} onClick={() => add(p.id)}>
                <StudioPhoto src={p.image} alt="" /><span dir="auto">+ {p.title}</span>
              </button>
            ))}
          </div>
          {!found.length && <p>{available.length ? 'אין בספרייה מוצר מאושר שמתאים לחיפוש.' : 'מוצרים יופיעו כאן אחרי שיאושרו במסך ״הצעות AI״.'}</p>}
        </div>
      )}
      <div className="st-suggest">
        <button onClick={() => propose(suggest(pool, b).filter((x) => !b.pieces.some((p) => p.id === x.id)))}>השלמת חדר אוטומטית</button>
      </div>
      {!!suggestion.length && (
        <div className="db-panel db-block">
          <h4>פריטים מוצעים לאישור</h4>
          {suggestion.map((p) => (
            <div key={p.id} className="db-row">
              <span>{pool.find((x) => x.id === p.id)?.title}</span>
              <button onClick={() => { add(p.id); propose((old) => old.filter((x) => x.id !== p.id)) }}>אישור</button>
              <button onClick={() => propose((old) => old.filter((x) => x.id !== p.id))}>דחייה</button>
            </div>
          ))}
          <button className="dark" onClick={() => { update({ pieces: [...b.pieces, ...suggestion.filter((p) => available.some((x) => x.id === p.id))] }); propose([]) }}>אישור כל ההצעה</button>
        </div>
      )}
      {present.length > 1 && (
        <div className="st-chips" role="group" aria-label="סינון הפריטים">
          <button aria-pressed={!filter} onClick={() => setFilter('')}>הכול</button>
          {present.map((c) => <button key={c} aria-pressed={filter === c} onClick={() => setFilter(filter === c ? '' : c)}>{c}</button>)}
        </div>
      )}
      <ul className="st-products" data-items>
        {shown.map(({ p, item }) => {
          const name = item?.title || 'מוצר חסר'
          return (
            <li key={p.id} data-item={p.id} data-selected={id === p.id || undefined}>
              <button aria-label={name} aria-pressed={id === p.id} onClick={() => { select(p.id); showAlternatives() }}>
                <StudioPhoto src={item?.image} alt="" />
                <span dir="auto">{name}</span>
                <small>{[item?.supplier, p.optional && 'אופציונלי'].filter(Boolean).join(' · ')}</small>
              </button>
              {p.locked ? <span className="st-lock"><Lock size={13} aria-label="נעול" /></span> : (
                <button className="st-x" aria-label={'הסרת ' + name + ' מהקולקציה'} onClick={() => update({ pieces: b.pieces.filter((x) => x.id !== p.id) })}><X size={14} /></button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
