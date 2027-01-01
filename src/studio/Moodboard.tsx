import { useRef, useState } from 'react'
import { Maximize2, X } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { FilePicker } from './FilePicker'
import { StudioPhoto } from './StudioPhoto'
import { isHex, type Board, type Material, type PaletteColour, type Product, type Piece } from './model'
import { PALETTE_SIZE, boardPalette, hideSample, mergePalette, moodboardApproved, moodboardKey, restoreSamples, samplePhoto } from './moodboard'
import { artSubtitle, artTitle, moodArt, moodFileName, PAGE, snapshotMoodboard } from './moodArt'

type Props = { b: Board; pool: Product[]; update: (v: Partial<Board>) => void }
const FROM: Record<string, string> = { wall: 'גוון הקיר', scale: 'מסקלת הצבעים', photo: 'נדגם מתמונת המוצר', manual: 'נבחר ידנית' }
export const boardProducts = (b: Board, pool: Product[]) => b.pieces.flatMap((x) => pool.find((p) => p.id === x.id) ?? [])
/** What an approved moodboard needs. A removed sample is a choice, so the palette may be shorter than six. */
export const moodMissing = (b: Board, products: Product[]) =>
  [!products.length && 'פריטים', !boardPalette(b).length && 'גוון אחד לפחות', !b.materials?.length && 'חומר אחד לפחות'].filter(Boolean) as string[]

/** The composed moodboard. The JPEG is drawn from the same layout, without the buttons. */
export function ArtBoard({ b, products, id, select, update }: { b: Board; products: Product[]; id?: string; select?: (id: string) => void; update?: Props['update'] }) {
  const art = moodArt(b, products)
  const drag=useRef<{id:string;startX:number;startY:number;x:number;y:number;w:number;h:number;pointer:number}|null>(null)
  const sheet=useRef<HTMLDivElement>(null)
  const at = (box: { x: number; y: number; w: number; h: number }) => ({ left: (box.x / PAGE) * 100 + '%', top: (box.y / art.height) * 100 + '%', width: (box.w / PAGE) * 100 + '%', height: (box.h / art.height) * 100 + '%' })
  return (
    <div ref={sheet} className="mb-art" data-moodboard-sheet style={{ aspectRatio: PAGE + '/' + art.height }}>
      <div className="mb-art-title"><h4 dir="auto">{artTitle(b)}</h4><p>{artSubtitle(b)}</p></div>
      <div className="mb-art-canvas" style={at(art.canvas)} />
      {art.items.map((item) => {
        const style = { ...at(item), zIndex: item.z, transform: `rotate(${item.rot}deg)` }
        const picture = <StudioPhoto src={item.src} alt={item.label} />
        const cls = 'mb-art-item' + (item.pin ? ' pin' : '')
        return select ? <button key={item.id} className={cls} style={style} aria-label={'במודבורד: ' + item.label} aria-pressed={id === item.id} onClick={() => select(item.id)}
          onPointerDown={e=>{select(item.id);if(!update||b.pieces.find(p=>p.id===item.id)?.poseLocked||!sheet.current)return;e.currentTarget.setPointerCapture(e.pointerId);const r=sheet.current.getBoundingClientRect();drag.current={id:item.id,startX:e.clientX,startY:e.clientY,x:item.x,y:item.y,w:r.width,h:r.height,pointer:e.pointerId}}}
          onPointerMove={e=>{const d=drag.current;if(!d||d.id!==item.id||d.pointer!==e.pointerId)return;const x=Math.max(art.canvas.x,Math.min(art.canvas.x+art.canvas.w-item.w,d.x+(e.clientX-d.startX)*PAGE/d.w));const y=Math.max(art.canvas.y,Math.min(art.canvas.y+art.canvas.h-item.h,d.y+(e.clientY-d.startY)*art.height/d.h));e.currentTarget.style.left=x/PAGE*100+'%';e.currentTarget.style.top=y/art.height*100+'%'}}
          onPointerCancel={e=>{drag.current=null;e.currentTarget.style.left=String(style.left);e.currentTarget.style.top=String(style.top)}}
          onPointerUp={e=>{const d=drag.current;drag.current=null;if(!d||!update||d.id!==item.id||Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<3)return;const x=parseFloat(e.currentTarget.style.left)*PAGE/100,y=parseFloat(e.currentTarget.style.top)*art.height/100;update({pieces:b.pieces.map(p=>p.id===item.id?{...p,moodPose:{x:(x-art.canvas.x)/art.canvas.w,y:(y-art.canvas.y)/art.canvas.h,w:item.w/Math.min(art.canvas.w,art.canvas.h),rotation:item.rot,z:item.z}}:p)})}}>{picture}</button> : <span key={item.id} className={cls} style={style}>{picture}</span>
      })}
      <div className="mb-art-story" style={at(art.story)}><h5 dir="ltr">Material &amp; Color Story</h5></div>
      {art.materials.map((s) => 'material' in s && (
        <figure key={s.material.id} className="mb-art-sample" style={at(s)}>
          <b className="mb-swatch"><StudioPhoto src={s.material.image} alt="" className={s.material.productId ? 'zoom' : ''} /></b>
          <figcaption>{s.material.name}</figcaption>
          {update && <button className="st-x" aria-label={'הסרת הדוגמית ' + s.material.name + ' מהמודבורד'} onClick={() => update({ materials: (b.materials || []).filter((x) => x.id !== s.material.id) })}><X size={13} /></button>}
        </figure>
      ))}
      {art.colours.map((s) => 'colour' in s && (
        <figure key={s.colour.hex} className="mb-art-sample" style={at(s)}>
          <i style={{ background: s.colour.hex }} />
          <figcaption>{s.colour.name}</figcaption>
          {update && <button className="st-x" aria-label={'הסרת הדוגמית ' + s.colour.name + ' מהמודבורד'} onClick={() => update(hideSample(b, s.colour))}><X size={13} /></button>}
        </figure>
      ))}
    </div>
  )
}

/** The moodboard column: the composed sheet, both exports, full size and approval. */
export function Moodboard({ b, pool, update, id, select, arrange, toRender }: Props & { id: string; select: (id: string) => void; arrange: React.ReactNode; toRender: () => void }) {
  const { uploadImage } = useData()
  const [busy, wait] = useState(false)
  const [note, notify] = useState('')
  const [view, show] = useState<'art' | 'room'>('art')
  const [tools,setTools]=useState(true)
  const [compact,setCompact]=useState(false)
  const [dock,setDock]=useState<'top'|'bottom'>('bottom')
  const [zoom,setZoom]=useState(100)
  const toolDrag=useRef(0)
  const full = useRef<HTMLDialogElement>(null)
  const products = boardProducts(b, pool)
  const approved = moodboardApproved(b)
  const missing = moodMissing(b, products)
  const image = b.moodImage
  const focus=(v:string)=>{select(v);setTools(true);setCompact(false)}
  const layout=moodArt(b,products)
  const selected=b.pieces.find(p=>p.id===id)
  const artItem=layout.items.find(p=>p.id===id)
  const pose=selected?.moodPose||(artItem?{x:(artItem.x-layout.canvas.x)/layout.canvas.w,y:(artItem.y-layout.canvas.y)/layout.canvas.h,w:artItem.w/Math.min(layout.canvas.w,layout.canvas.h),rotation:artItem.rot,z:artItem.z}:undefined)
  const editPiece=(v:Partial<Piece>)=>update({pieces:b.pieces.map(p=>p.id===id?{...p,...v}:p)})
  const editPose=(v:Partial<NonNullable<Piece['moodPose']>>)=>{if(pose&&!selected?.poseLocked)editPiece({moodPose:{...pose,...v}})}
  const zValues=layout.items.map(x=>x.z)
  const toolbar=tools&&selected&&artItem&&pose&&<aside className="st-pose-tools" aria-label="כלי עריכת קומפוזיציה">
    <div className="st-head"><button className="st-dock-handle" aria-label="הזזת סרגל עריכה" onPointerDown={e=>{toolDrag.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerUp={e=>{if(Math.abs(e.clientY-toolDrag.current)>28)setDock(e.clientY>toolDrag.current?'bottom':'top');else setDock(dock==='top'?'bottom':'top')}}>↕ מיקום הסרגל</button><strong>{artItem.label}</strong><button onClick={()=>setCompact(!compact)}>{compact?'הרחבה':'מזעור'}</button><button aria-label="סגירת סרגל" onClick={()=>setTools(false)}><X size={16}/></button></div>
    {!compact&&<><div className="st-pose-sliders"><label>גודל חזותי {Math.round(pose.w*100)}%<input aria-label="גודל חזותי" type="range" min="8" max="95" value={Math.round(pose.w*100)} disabled={selected.poseLocked} onChange={e=>editPose({w:+e.target.value/100})}/></label><label>רוטציה {pose.rotation}°<input aria-label="רוטציה" type="range" min="-180" max="180" value={pose.rotation} disabled={selected.poseLocked} onChange={e=>editPose({rotation:+e.target.value})}/></label></div>
    <div className="db-row"><button disabled={selected.poseLocked} onClick={()=>editPose({rotation:0})}>איפוס רוטציה</button><button disabled={selected.poseLocked} onClick={()=>editPiece({moodPose:undefined})}>איפוס פריסה</button><button disabled={selected.poseLocked} onClick={()=>editPose({z:pose.z+1})}>קדימה</button><button disabled={selected.poseLocked} onClick={()=>editPose({z:pose.z-1})}>אחורה</button><button disabled={selected.poseLocked} onClick={()=>editPose({z:Math.max(...zValues)+1})}>לחזית</button><button disabled={selected.poseLocked} onClick={()=>editPose({z:Math.min(...zValues)-1})}>לרקע</button></div>
    <div className="db-row"><button aria-pressed={!!selected.poseLocked} onClick={()=>editPiece({poseLocked:!selected.poseLocked})}>{selected.poseLocked?'שחרור תנוחה':'נעילת תנוחה'}</button><button aria-pressed={!!selected.productLocked} onClick={()=>editPiece({productLocked:!selected.productLocked})}>{selected.productLocked?'שחרור מוצר':'נעילת מוצר'}</button><button aria-pressed={!selected.optional} onClick={()=>editPiece({optional:!selected.optional})}>{selected.optional?'אופציונלי':'חובה'}</button></div>
    {!selected.productLocked&&<div className="st-inline-replacements">{pool.filter(p=>p.status==='approved'&&p.id!==id&&p.category===products.find(x=>x.id===id)?.category&&!b.pieces.some(x=>x.id===p.id)).slice(0,8).map(p=><button key={p.id} onClick={()=>{update({pieces:b.pieces.map(x=>x.id===id?{...x,id:p.id,moodPose:pose}:x),options:b.options.filter(o=>o.id!==p.id),plan:b.plan?.map(l=>l.productId===id?{...l,productId:p.id}:l)});focus(p.id)}}><StudioPhoto src={p.image} alt=""/><small>{p.title}</small></button>)}</div>}
    </>}
  </aside>
  async function exportJpeg() {
    wait(true)
    notify('')
    try {
      const { blob, image: made } = await snapshotMoodboard(b, products, (f) => uploadImage(f, 'package-gallery'))
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href
      a.download = moodFileName(b)
      a.click()
      setTimeout(() => URL.revokeObjectURL(href), 10000)
      update({ moodImage: made })
      notify('קובץ ה־JPEG ירד למכשיר ונשמר עם הגרסה הזו.')
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <section className="st-card st-mood" id="db-moodboard" aria-label="המודבורד">
      <div className="st-head">
        <h3>המודבורד שלך</h3>
        <div className="st-actions">
          <button aria-pressed={view === 'room'} onClick={() => show(view === 'art' ? 'room' : 'art')}>{view === 'art' ? 'סידור על הקיר' : 'חזרה למודבורד'}</button>
          <button disabled={!products.length} onClick={() => full.current?.showModal()}><Maximize2 size={15} aria-hidden />גודל מלא</button>
          <button disabled={busy || !products.length} onClick={() => void exportJpeg()}>{busy ? 'מכין…' : 'ייצוא JPEG'}</button>
          <button className="dark" disabled={!!missing.length} onClick={() => { if (!approved) update({ moodboard: moodboardKey(b) }); toRender() }}>ייצוא להדמיה</button>
        </div>
      </div>
      {note && <p role={note.startsWith('קובץ ה־JPEG') ? 'status' : 'alert'} data-mood-note>{note}</p>}
      {view === 'room' ? arrange : products.length ? <>{dock==='top'&&toolbar}<div className="st-zoom-tools"><button onClick={()=>setZoom(100)}>התאמה למסך</button><label>זום קנבס<input type="range" min={100} max={180} value={zoom} onChange={e=>setZoom(+e.target.value)}/></label></div><div className="st-art-viewport"><div style={{width:zoom+'%'}}><ArtBoard b={b} products={products} id={id} select={focus} update={update}/></div></div>{dock==='bottom'&&toolbar}</> : (
        <div className="mb-empty"><p>המודבורד נבנה מהפריטים שבוחרים. אפשר להוסיף פריט, או לבקש השלמת חדר אוטומטית.</p></div>
      )}
      <div className="st-approve">
        {approved ? <span data-moodboard="approved">✓ המודבורד אושר</span> : <button className="dark" disabled={!!missing.length} onClick={() => update({ moodboard: moodboardKey(b) })}>אישור המודבורד</button>}
        <p>{approved ? 'שינוי בפריטים, בדוגמיות או בקיר יבקש אישור מחדש.' : missing.length ? 'חסר לאישור: ' + missing.join(', ') : b.moodboard ? 'משהו השתנה מאז האישור הקודם, ולכן צריך לאשר שוב.' : 'המודבורד מתעדכן יחד עם הבחירות שלך.'}</p>
        {image && (image.key === moodboardKey(b) ? (
          <label className="db-check"><input type="checkbox" checked={!!image.forSite} disabled={!approved} onChange={(e) => update({ moodImage: { ...image, forSite: e.target.checked || undefined } })} />מאושר לשימוש באתר, אחרי בדיקת זכויות לתמונות. האישור נשמר עם הגרסה ואינו מפרסם כלום מעצמו.</label>
        ) : <p>קובץ ה־JPEG האחרון נוצר לפני השינויים. להדמיה נוצר תמיד קובץ חדש.</p>)}
      </div>
      <dialog ref={full} className="mb-full" aria-label="מודבורד בגודל מלא">
        <button aria-label="סגירה" onClick={() => full.current?.close()}><X size={20} /></button>
        <ArtBoard b={b} products={products} id={id} select={focus} update={update}/>
        {toolbar}
      </dialog>
    </section>
  )
}

/** Colour & Material Story in detail: every sample can be removed, brought back or replaced without touching products or the wall shade. */
export function Palette({ b, pool, update, catalogue }: Props & { catalogue: Material[] }) {
  const { colorScales, uploadImage } = useData()
  const [busy, wait] = useState(false)
  const [note, notify] = useState('')
  const [name, setName] = useState('')
  const [hex, setHex] = useState('')
  const [from, setFrom] = useState('')
  const [picking, pick] = useState(false)
  const products = boardProducts(b, pool)
  const shown = boardPalette(b)
  const own = b.palette || []
  const materials = b.materials || []
  const scale = colorScales.find((s) => s.id === b.scale)
  const others = catalogue.filter((m) => !materials.some((x) => x.image === m.image && x.name === m.name))
  const add = (found: PaletteColour[]) => update({ palette: mergePalette(shown, found).filter((c) => c.from !== 'wall') })
  async function run(f: () => Promise<void>) {
    wait(true)
    notify('')
    try { await f() } catch (e) { notify(e instanceof Error ? e.message : String(e)) } finally { wait(false) }
  }
  async function sample() {
    const found: PaletteColour[] = []
    const blocked: string[] = []
    for (const p of products) {
      const colour = p.image ? await samplePhoto(p.image) : null
      if (colour) found.push({ hex: colour, name: p.title.slice(0, 40), from: 'photo' })
      else blocked.push(p.title)
    }
    add(found)
    notify(blocked.length ? 'לא ניתן לקרוא צבע מהתמונה של: ' + blocked.join(', ') + '. אפשר להוסיף את הגוון ידנית.' : 'הגוונים נדגמו מתמונות המוצרים. אלה גוונים להמחשה, לא קודי ספק.')
  }
  return (
    <section className="st-card" id="db-palette" aria-label="פלטת הקולקציה">
      <div className="st-head"><h3>פלטת הקולקציה · <span dir="ltr">Color &amp; Material Story</span></h3><bdi dir="ltr">{shown.length} / {PALETTE_SIZE}</bdi></div>
      <p>הסרת דוגמית משנה רק את המודבורד. המוצרים, רשימת הקניות וגוון הקיר לא משתנים.</p>
      <ul className="st-swatches">
        {shown.map((c) => (
          <li key={c.hex} data-palette={c.from}>
            <i style={{ background: c.hex }} />
            <button className="st-x" aria-label={'הסרת הגוון ' + c.name} onClick={() => update(hideSample(b, c))}><X size={14} /></button>
            {c.from === 'wall' ? <span>{c.name}</span> : <input aria-label={'שם הגוון ' + c.hex} value={c.name} onChange={(e) => update({ palette: own.map((x) => (x.hex === c.hex ? { ...x, name: e.target.value } : x)) })} />}
            <small><bdi dir="ltr">{c.hex}</bdi> · {FROM[c.from] || FROM.manual}</small>
          </li>
        ))}
      </ul>
      <div className="db-row st-tools">
        {!!b.removedPalette?.length && <button onClick={() => update(restoreSamples(b))}>החזרת הדוגמיות שהוסרו ({b.removedPalette.length})</button>}
        {shown.length < PALETTE_SIZE && <>
          <button disabled={busy || !products.length} onClick={() => run(sample)}>דגימה מתמונות הפריטים</button>
          <button disabled={!scale} onClick={() => add((scale?.colors || []).map((c) => ({ hex: c.hex.toUpperCase(), name: c.name, from: 'scale' })))}>השלמה מסקלת הצבעים</button>
          <input type="color" aria-label="בחירת גוון" value={isHex(hex) ? hex : '#CDBCA6'} onChange={(e) => setHex(e.target.value.toUpperCase())} />
          <button disabled={!isHex(hex)} onClick={() => { if (shown.some((c) => c.hex === hex)) notify('הגוון כבר בפלטה.'); else { update({ palette: [...own, { hex, name: hex, from: 'manual' }] }); setHex('') } }}>הוספת גוון ידני</button>
        </>}
      </div>
      <div className="st-head"><h4>החומרים שנבחרו</h4><button aria-expanded={picking} disabled={!others.length} onClick={() => pick(!picking)}>+ מהקטלוג</button></div>
      {picking && !!others.length && (
        <div className="st-materials st-catalogue" role="region" aria-label="קטלוג החומרים">
          {others.map((m) => (
            <button key={m.id} onClick={() => update({ materials: [...materials, { ...m, id: crypto.randomUUID() }] })}><span className="mb-swatch"><StudioPhoto src={m.image} alt="" className={m.productId ? 'zoom' : ''} /></span>+ {m.name}</button>
          ))}
        </div>
      )}
      <ul className="st-materials">
        {materials.map((m) => (
          <li key={m.id} data-material>
            <span className="mb-swatch"><StudioPhoto src={m.image} alt="" className={m.productId ? 'zoom' : ''} /></span>
            <strong>{m.name}</strong>
            <small>{m.productId ? 'מתוך ' + (pool.find((p) => p.id === m.productId)?.title || 'מוצר שכבר לא בספרייה') : 'תמונה שהועלתה'}</small>
            <button className="st-x" aria-label={'הסרת החומר ' + m.name} onClick={() => update({ materials: materials.filter((x) => x.id !== m.id) })}><X size={14} /></button>
          </li>
        ))}
      </ul>
      <details>
        <summary>הוספת חומר חדש</summary>
        <p>כל חומר מוצג מתוך צילום אמיתי: תקריב מתמונת המוצר, או תמונה שמעלים.</p>
        <div className="db-fields">
          <label>שם החומר<input value={name} placeholder="למשל אלון טבעי" onChange={(e) => setName(e.target.value)} /></label>
          <label>תקריב מתוך פריט
            <select value={from} onChange={(e) => { const p = products.find((x) => x.id === e.target.value); setFrom(e.target.value); if (!name.trim() && p) setName(p.facts?.material || p.materialTags || '') }}>
              <option value="">בחירת פריט</option>
              {products.filter((p) => p.image).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
        </div>
        <div className="db-row">
          <button disabled={!name.trim() || !from} onClick={() => {
            const p = products.find((x) => x.id === from)
            if (!p) return
            update({ materials: [...materials, { id: crypto.randomUUID(), name: name.trim(), image: p.image, productId: p.id }] })
            setName(''); setFrom('')
          }}>הוספת החומר</button>
          <FilePicker caption="או העלאת צילום חומר" accept="image/*" disabled={busy || !name.trim()} onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void run(async () => { const image = await uploadImage(file, 'product'); update({ materials: [...materials, { id: crypto.randomUUID(), name: name.trim(), image }] }); setName('') })
          }} />
        </div>
      </details>
      {(busy || note) && <p role={note ? 'alert' : undefined}>{busy ? 'בעבודה…' : note}</p>}
    </section>
  )
}

/** The inspiration picture stays in the studio; it never goes to the package. */
export function Inspiration({ b, update }: Pick<Props, 'b' | 'update'>) {
  const { uploadImage } = useData()
  const [note, notify] = useState('')
  return (
    <div className="st-inspiration">
      {b.inspiration && <figure><StudioPhoto src={b.inspiration} alt="תמונת ההשראה" /><figcaption>השראה</figcaption></figure>}
      <FilePicker caption={b.inspiration ? 'החלפת תמונת ההשראה' : 'הוספת תמונת השראה'} accept="image/*" onChange={(e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void uploadImage(file, 'product').then((url) => { notify(''); update({ inspiration: url }) }).catch((err) => notify(err instanceof Error ? err.message : String(err)))
      }} />
      {b.inspiration && <button onClick={() => update({ inspiration: undefined })}>הסרה</button>}
      {note && <p role="alert">{note}</p>}
    </div>
  )
}
