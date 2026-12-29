import { useRef, useState } from 'react'
import { StudioPhoto } from './StudioPhoto'
import { Lock, LockOpen, Trash2 } from 'lucide-react'
import { ItemAlternatives } from './ItemAlternatives'
import { isHoop, piece, suggest, type Board, type Product, type Piece } from './model'

export function Canvas({ b, pool, update }: { b: Board; pool: Product[]; update: (v: Partial<Board>) => void }) {
  const [id, select] = useState('')
  const drag = useRef<{ x: number; y: number; left: number; top: number } | undefined>(undefined)
  const current = b.pieces.find((x) => x.id === id)
  const item = pool.find((x) => x.id === id)
  const available = pool.filter((x) => x.status === 'approved' && !b.pieces.some((p) => p.id === x.id))
  const patch = (v: Partial<Piece>) => update({ pieces: b.pieces.map((p) => (p.id === id ? { ...p, ...v } : p)) })
  const [q, search] = useState('')
  const [drawer,setDrawer]=useState(false)
  const [suggestion,propose]=useState<Piece[]>([])
  const roomHeight=b.roomHeight||240
  const height=(p:Piece)=>{
    const product=pool.find(x=>x.id===p.id)
    return b.scaleMode&&product&&Number(product.width)>0&&Number(product.facts?.height)>0?Math.min(100,(Number(product.facts?.height)/roomHeight)*100):Math.min(100,p.w*(b.scaleMode?b.roomWidth/roomHeight:1))
  }
  function add(id:string,x?:number,y?:number){
    if(!available.some(p=>p.id===id))return
    let next=piece(id,b.pieces.length)
    const item=available.find(p=>p.id===id)!
    if(b.scaleMode&&Number(item.width)>0&&b.roomWidth>=Number(item.width))next={...next,w:100*Number(item.width)/b.roomWidth}
    next={...next,x:Math.min(100-next.w,x??next.x),y:Math.min(100-height(next),y??next.y)}
    update({pieces:[...b.pieces,next]});select(id);setDrawer(false)
  }

  return (
    <div className="db-layout">
      <div>
        <div className="db-row">
          <button onClick={()=>propose(suggest(pool,b).filter(x=>!b.pieces.some(p=>p.id===x.id)))}>השלמת חדר אוטומטית</button>
          <button className="db-mobile-drawer" onClick={()=>setDrawer(!drawer)} aria-expanded={drawer}>ספריית מוצרים {available.length}</button>
          <button aria-pressed={!!b.scaleMode} onClick={()=>{const next=!b.scaleMode;update({scaleMode:next,pieces:next?b.pieces.map(p=>{const item=pool.find(x=>x.id===p.id);const w=!p.locked&&item&&Number(item.width)>0&&b.roomWidth>=Number(item.width)?100*Number(item.width)/b.roomWidth:p.w;return {...p,w,x:Math.min(p.x,100-w),y:Math.min(p.y,Math.max(0,100-(w*b.roomWidth/roomHeight)))}}):b.pieces})}}>{b.scaleMode?'קנה מידה אמיתי (מידות מאומתות)':'מצב חופשי'}</button>
          <label>
            רוחב קיר בס״מ{' '}
            <input
              type="number"
              min={1}
              value={b.roomWidth}
              onChange={(e) => update({ roomWidth: Math.max(50,Math.min(3000,Number(e.target.value)||50)) })}
            />
          </label>
        </div>
        <label className="db-wall-height">גובה קיר בס״מ<input type="number" min={50} max={1000} value={roomHeight} onChange={e=>update({roomHeight:Math.max(50,Math.min(1000,+e.target.value||240))})}/></label>
        {!!suggestion.length&&<section className="db-block db-panel"><h3>פריטים מוצעים לאישור</h3>{suggestion.map(p=><div key={p.id} className="db-row"><span>{pool.find(x=>x.id===p.id)?.title}</span><button onClick={()=>{add(p.id);propose(old=>old.filter(x=>x.id!==p.id))}}>אישור</button><button onClick={()=>propose(old=>old.filter(x=>x.id!==p.id))}>דחייה</button></div>)}<button onClick={()=>{update({pieces:[...b.pieces,...suggestion.filter(p=>available.some(x=>x.id===p.id))]});propose([])}}>אישור כל ההצעה</button></section>}
        <div className="db-canvas" dir="ltr" style={{aspectRatio:b.scaleMode?b.roomWidth+'/'+roomHeight:'1'}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(available.some(p=>p.id===id)){const r=e.currentTarget.getBoundingClientRect();add(id,Math.max(0,(e.clientX-r.left)/r.width*100),Math.max(0,(e.clientY-r.top)/r.height*100))}}}>
          {!b.pieces.length && <p dir="rtl">בחרו מוצר מהספרייה כדי להתחיל לעצב</p>}
          {b.pieces.map((p) => {
            const product = pool.find((x) => x.id === p.id)
            return (
              <button
                key={p.id}
                aria-label={product?.title || 'מוצר חסר'}
                aria-pressed={id === p.id}
                style={{ width: p.w + '%',height:height(p)+'%', left: p.x + '%', top: p.y + '%' }}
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
                  el.style.top = Math.max(0, Math.min(100 - height(p), d.top + ((e.clientY - d.y) * 100) / r.height)) + '%'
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
                  <StudioPhoto src={product.image} alt={product.title}/>
                ) : (
                  product?.title || 'מוצר חסר'
                )}
                {p.locked && <Lock size={16} />}
                {p.optional && <small className="db-optional">אופציונלי</small>}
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
              <button aria-pressed={!current.optional} onClick={() => patch({ optional: !current.optional })} data-piece-optional>
                {current.optional ? 'אקססוריז אופציונלי' : 'פריט חובה'}
              </button>
              <button
                disabled={current.locked}
                aria-label="הסרה מהלוח"
                onClick={() => update({ pieces: b.pieces.filter((p) => p.id !== id) })}
              >
                <Trash2 size={17} />
              </button>
            </div>
            <label data-mount>
              גובה התקנה מהרצפה בס״מ{isHoop(item) ? ' (חובה לסל כדורסל, עד הטבעת)' : ' (לא חובה)'}
              <input
                key={id + (current.mountCm || '')}
                type="number"
                min={1}
                max={roomHeight}
                placeholder="לפי הגיל, המוצר והחדר"
                defaultValue={current.mountCm || ''}
                onBlur={(e) => {
                  const cm = Math.round(+e.target.value) || undefined
                  if (cm !== current.mountCm) patch({ mountCm: cm && cm > 0 ? cm : undefined })
                }}
              />
              <small>גילאי {b.age} · גובה הקיר {roomHeight} ס״מ{item.facts?.height ? ' · גובה המוצר ' + item.facts.height + ' ס״מ' : ''}. הגובה בהדמיה אינו מחליף את הוראות ההתקנה והבטיחות של המוצר.</small>
            </label>
            {!current.locked && (
              <>
                <label>
                  גודל
                  <input
                    type="range"
                    min="3"
                    max="100"
                    disabled={b.scaleMode}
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
            <ItemAlternatives b={b} item={item} pool={pool} update={update} select={select} />
          </div>
        )}
      </div>
      <aside className={drawer?'db-drawer open':'db-drawer'}>
        <div className="db-row"><h3>ספריית מוצרים</h3><button className="db-mobile-drawer" onClick={()=>setDrawer(false)}>סגירה</button></div>
        <input placeholder="חיפוש לפי שם או תגית" value={q} onChange={(e) => search(e.target.value)} />
        <div className="db-grid">
          {available
            .filter((p) => (p.title + p.tags + p.category).includes(q))
            .map((p) => (
              <button
                key={p.id}
                draggable onDragStart={e=>e.dataTransfer.setData('text/plain',p.id)} onClick={()=>add(p.id)}
              >
                <StudioPhoto src={p.image} alt="" />+ {p.title}
              </button>
            ))}
        </div>
        {!available.length && <p>מוצרים נוספים יופיעו כאן אחרי אישור בסינון.</p>}
      </aside>
    </div>
  )
}
