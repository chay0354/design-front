import { useRef, useState } from 'react'
import { Maximize2, X } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { FilePicker } from './FilePicker'
import { StudioPhoto } from './StudioPhoto'
import { isHex, type Board, type PaletteColour, type Product } from './model'
import { PALETTE_SIZE, boardPalette, mergePalette, moodboardApproved, moodboardKey, samplePhoto } from './moodboard'

type Props = { b: Board; pool: Product[]; update: (v: Partial<Board>) => void }
const FROM: Record<string, string> = { wall: 'גוון הקיר', scale: 'מסקלת הצבעים', photo: 'נדגם מתמונת המוצר', manual: 'נבחר ידנית' }

/** The presentation sheet: the collection's items, palette and materials composed together. It is separate from the working canvas. */
function Sheet({ b, products }: { b: Board; products: Product[] }) {
  const palette = boardPalette(b)
  return (
    <div className="mb-sheet" data-moodboard-sheet>
      <header>
        <h4 dir="auto">{b.name}</h4>
        <p>{[b.topic, b.style, 'גיל ' + b.age].filter(Boolean).join(' · ')}</p>
      </header>
      <div className="mb-items">
        {b.inspiration && <figure className="mb-inspiration"><StudioPhoto src={b.inspiration} alt="תמונת ההשראה" /><figcaption>השראה</figcaption></figure>}
        {products.map((p) => (
          <figure key={p.id}><StudioPhoto src={p.image} alt={p.title} /><figcaption dir="auto">{p.title}</figcaption></figure>
        ))}
      </div>
      <section className="mb-story">
        <h5 dir="ltr">Material &amp; Color Story</h5>
        <div className="mb-palette">
          {palette.map((c) => <span key={c.hex}><i style={{ background: c.hex }} />{c.name}</span>)}
        </div>
        {!!b.materials?.length && (
          <div className="mb-materials">
            {b.materials.map((m) => <span key={m.id}><b className="mb-swatch"><StudioPhoto src={m.image} alt={m.name} className={m.productId ? 'zoom' : ''} /></b>{m.name}</span>)}
          </div>
        )}
      </section>
    </div>
  )
}

export function Moodboard({ b, pool, update }: Props) {
  const { colorScales, uploadImage } = useData()
  const [busy, wait] = useState(false)
  const [note, notify] = useState('')
  const [name, setName] = useState('')
  const [hex, setHex] = useState('')
  const [from, setFrom] = useState('')
  const full = useRef<HTMLDialogElement>(null)
  const products = b.pieces.flatMap((x) => pool.find((p) => p.id === x.id) ?? [])
  const shown = boardPalette(b)
  const own = b.palette || []
  const materials = b.materials || []
  const approved = moodboardApproved(b)
  const scale = colorScales.find((s) => s.id === b.scale)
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
  const missing = [!products.length && 'פריטים בלוח', shown.length < PALETTE_SIZE && 'פלטה של 6 גוונים (יש ' + shown.length + ')', !materials.length && 'חומר אחד לפחות'].filter(Boolean)

  return (
    <details className="db-block" id="db-moodboard" open={products.length > 0}>
      <summary>מודבורד, פלטה וחומרים{approved ? ' · אושר' : ''}</summary>
      {!products.length ? <p>המודבורד נבנה מהפריטים שבלוח העיצוב. מוסיפים פריט אחד כדי להתחיל.</p> : (
        <>
          <Sheet b={b} products={products} />
          <div className="db-row">
            <button onClick={() => full.current?.showModal()}><Maximize2 size={15} aria-hidden />מודבורד בגודל מלא</button>
            {approved ? <span data-moodboard="approved">✓ המודבורד אושר</span> : (
              <button className="dark" disabled={!!missing.length} onClick={() => update({ moodboard: moodboardKey(b) })}>אישור המודבורד</button>
            )}
          </div>
          {!approved && <p>{missing.length ? 'חסר לאישור: ' + missing.join(', ') : b.moodboard ? 'משהו השתנה מאז האישור הקודם, ולכן צריך לאשר שוב.' : 'שינוי בפריטים, בפלטה, בחומרים או בקיר אחרי האישור יבקש אישור מחדש.'}</p>}
          <dialog ref={full} className="mb-full" aria-label="מודבורד בגודל מלא">
            <button aria-label="סגירה" onClick={() => full.current?.close()}><X size={20} /></button>
            <Sheet b={b} products={products} />
          </dialog>
        </>
      )}

      <h3>פלטת הקולקציה · <bdi dir="ltr">{shown.length} / {PALETTE_SIZE}</bdi></h3>
      <ul className="mb-edit">
        {shown.map((c) => (
          <li key={c.hex} data-palette={c.from}>
            <i style={{ background: c.hex }} />
            {c.from === 'wall' ? <span>{c.name}</span> : <input aria-label={'שם הגוון ' + c.hex} value={c.name} onChange={(e) => update({ palette: own.map((x) => (x.hex === c.hex ? { ...x, name: e.target.value } : x)) })} />}
            <small><bdi dir="ltr">{c.hex}</bdi> · {FROM[c.from] || FROM.manual}</small>
            {c.from !== 'wall' && <button aria-label={'הסרת הגוון ' + c.name} onClick={() => update({ palette: own.filter((x) => x.hex !== c.hex) })}><X size={15} /></button>}
          </li>
        ))}
      </ul>
      {shown.length < PALETTE_SIZE && (
        <div className="db-row">
          <button disabled={busy || !products.length} onClick={() => run(sample)}>דגימה מתמונות הפריטים</button>
          <button disabled={!scale} onClick={() => add((scale?.colors || []).map((c) => ({ hex: c.hex.toUpperCase(), name: c.name, from: 'scale' })))}>השלמה מסקלת הצבעים</button>
          <input type="color" aria-label="בחירת גוון" value={isHex(hex) ? hex : '#CDBCA6'} onChange={(e) => setHex(e.target.value.toUpperCase())} />
          <button disabled={!isHex(hex)} onClick={() => { if (shown.some((c) => c.hex === hex)) notify('הגוון כבר בפלטה.'); else { update({ palette: [...own, { hex, name: hex, from: 'manual' }] }); setHex('') } }}>הוספת גוון ידני</button>
        </div>
      )}

      <h3>חומרים ומרקמים</h3>
      <p>כל חומר מוצג מתוך צילום אמיתי: תקריב מתמונת המוצר, או תמונה שמעלים.</p>
      <ul className="mb-edit">
        {materials.map((m) => (
          <li key={m.id} data-material>
            <span className="mb-swatch"><StudioPhoto src={m.image} alt="" className={m.productId ? 'zoom' : ''} /></span>
            <span>{m.name}</span>
            <small>{m.productId ? 'מתוך ' + (pool.find((p) => p.id === m.productId)?.title || 'מוצר שכבר לא בספרייה') : 'תמונה שהועלתה'}</small>
            <button aria-label={'הסרת החומר ' + m.name} onClick={() => update({ materials: materials.filter((x) => x.id !== m.id) })}><X size={15} /></button>
          </li>
        ))}
      </ul>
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
      <h3>תמונת השראה</h3>
      <div className="db-row">
        <FilePicker caption={b.inspiration ? 'החלפת תמונת ההשראה' : 'הוספת תמונת השראה'} accept="image/*" disabled={busy} onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void run(async () => update({ inspiration: await uploadImage(file, 'product') }))
        }} />
        {b.inspiration && <button onClick={() => update({ inspiration: undefined })}>הסרה</button>}
      </div>
      <p>תמונת ההשראה נשארת בסטודיו ולא עוברת לחבילה באתר.</p>
      {(busy || note) && <p role={note ? 'alert' : undefined}>{busy ? 'בעבודה…' : note}</p>}
    </details>
  )
}
