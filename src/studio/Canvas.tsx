import { useRef, useState } from 'react'
import { Lock, LockOpen, Trash2 } from 'lucide-react'
import { piece, suggest, type Board, type Product, type Piece } from './model'

export function Canvas({ b, pool, update }: { b: Board; pool: Product[]; update: (v: Partial<Board>) => void }) {
  const [id, select] = useState('')
  const drag = useRef<{ x: number; y: number; left: number; top: number } | undefined>(undefined)
  const current = b.pieces.find((x) => x.id === id)
  const item = pool.find((x) => x.id === id)
  const available = pool.filter((x) => x.status === 'approved' && !b.pieces.some((p) => p.id === x.id))
  const patch = (v: Partial<Piece>) => update({ pieces: b.pieces.map((p) => (p.id === id ? { ...p, ...v } : p)) })
  const [q, search] = useState('')
  return (
    <div className="db-layout">
      <div>
        <div className="db-row">
          <button onClick={() => update({ pieces: suggest(pool, b) })}>השלמת חדר אוטומטית</button>
          <label>
            רוחב קיר בס״מ{' '}
            <input
              type="number"
              min={1}
              value={b.roomWidth}
              onChange={(e) => update({ roomWidth: Number(e.target.value) })}
            />
          </label>
        </div>
        <div className="db-canvas" dir="ltr">
          {!b.pieces.length && <p dir="rtl">בחרו מוצר מהספרייה כדי להתחיל לעצב</p>}
          {b.pieces.map((p) => {
            const product = pool.find((x) => x.id === p.id)
            return (
              <button
                key={p.id}
                aria-label={product?.title || 'מוצר חסר'}
                aria-pressed={id === p.id}
                style={{ width: p.w + '%', left: p.x + '%', top: p.y + '%' }}
                onClick={() => select(p.id)}
                onPointerDown={(e) => {
                  select(p.id)
                  if (p.locked) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { x: e.clientX, y: e.clientY, left: p.x, top: p.y }
                }}
                onPointerMove={(e) => {
                  if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId) || p.locked) return
                  const d = drag.current,
                    el = e.currentTarget,
                    r = el.parentElement!.getBoundingClientRect()
                  el.style.left = Math.max(0, Math.min(100 - p.w, d.left + ((e.clientX - d.x) * 100) / r.width)) + '%'
                  el.style.top = Math.max(0, Math.min(100 - p.w, d.top + ((e.clientY - d.y) * 100) / r.height)) + '%'
                }}
                onPointerCancel={(e) => {
                  drag.current = undefined
                  e.currentTarget.style.left = p.x + '%'
                  e.currentTarget.style.top = p.y + '%'
                }}
                onPointerUp={(e) => {
                  if (!drag.current || p.locked) return
                  drag.current = undefined
                  const x = parseFloat(e.currentTarget.style.left),
                    y = parseFloat(e.currentTarget.style.top)
                  if (p.x !== x || p.y !== y)
                    update({ pieces: b.pieces.map((v) => (v.id === p.id ? { ...v, x, y } : v)) })
                }}
              >
                {product?.image ? (
                  <img draggable={false} src={product.image} alt={product.title} />
                ) : (
                  product?.title || 'מוצר חסר'
                )}
                {p.locked && <Lock size={16} />}
              </button>
            )
          })}
        </div>
        {current && !item && (
          <div className="db-row">
            <p>המוצר כבר לא בספרייה. אפשר להסיר אותו מהלוח.</p>
            <button onClick={()=>{
              update({pieces:b.pieces.filter(p=>p.id!==id),options:b.options.filter(o=>o.id!==id)})
              select('')
            }}>הסרת מוצר חסר</button>
          </div>
        )}
        {current && item && (
          <div className="db-tools">
            <div className="db-row">
              <strong>{item.title}</strong>
              <button onClick={() => patch({ locked: !current.locked })}>
                {current.locked ? <LockOpen size={16} /> : <Lock size={16} />}
                {current.locked ? 'שחרור' : 'נעילה'}
              </button>
              <button
                disabled={current.locked}
                aria-label="הסרה מהלוח"
                onClick={() => update({ pieces: b.pieces.filter((p) => p.id !== id) })}
              >
                <Trash2 size={17} />
              </button>
            </div>
            {!current.locked && (
              <>
                <label>
                  גודל
                  <input
                    type="range"
                    min="3"
                    max="100"
                    value={current.w}
                    onChange={(e) => {
                      const w = +e.target.value
                      patch({ w, x: Math.min(current.x, 100 - w), y: Math.min(current.y, 100 - w) })
                    }}
                  />
                </label>
                <div className="db-row">
                  <button
                    disabled={!(+item.width > 0 && b.roomWidth >= +item.width)}
                    onClick={() => {
                      const w = (+item.width * 100) / b.roomWidth
                      patch({ w, x: Math.min(current.x, 100 - w), y: Math.min(current.y, 100 - w) })
                    }}
                  >
                    לפי רוחב המוצר
                  </button>
                  <button onClick={() => update({ pieces: [...b.pieces.filter((p) => p.id !== id), current] })}>
                    העברה לחזית
                  </button>
                  <label>
                    כמות
                    <input
                      type="number"
                      min={1}
                      value={current.qty}
                      onChange={(e) => patch({ qty: Math.max(1, Math.floor(+e.target.value)) })}
                    />
                  </label>
                </div>
                <select
                  aria-label="החלפת מוצר"
                  value=""
                  onChange={(e) => {
                    patch({ id: e.target.value })
                    select(e.target.value)
                  }}
                >
                  <option disabled value="">
                    החלפה באותו מיקום
                  </option>
                  {available
                    .filter((p) => p.category === item.category)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                </select>
              </>
            )}
          </div>
        )}
      </div>
      <aside>
        <h3>ספריית מוצרים</h3>
        <input placeholder="חיפוש לפי שם או תגית" value={q} onChange={(e) => search(e.target.value)} />
        <div className="db-grid">
          {available
            .filter((p) => (p.title + p.tags + p.category).includes(q))
            .map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  update({ pieces: [...b.pieces, piece(p.id, b.pieces.length)] })
                  select(p.id)
                }}
              >
                {p.image && <img loading="lazy" src={p.image} alt="" />}+ {p.title}
              </button>
            ))}
        </div>
        {!available.length && <p>מוצרים נוספים יופיעו כאן אחרי אישור בסינון.</p>}
      </aside>
    </div>
  )
}
