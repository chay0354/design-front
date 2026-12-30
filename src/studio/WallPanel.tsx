import { useRef, useState } from 'react'
import { renderElevation } from '../components/guides/mainWallEngine'
import { paintPlan, WALL_LAYOUTS, type WallLayout } from '../utils/paint'
import { canHaveCornice, compositionIssues, compositionKey, isHex, legalCompositions, NO_PICTURES, type Board, type WallShade } from './model'
import { PrivateImage } from '../components/guides/PrivateImage'
import { X } from 'lucide-react'
import { FAN, familyShades, findShade } from './nirlatFan'

const layouts = Object.keys(WALL_LAYOUTS) as WallLayout[]
/** The treatment drawn by the approved elevation engine, in the chosen shade. An illustration, not measurements. */
const sketch = (layout: WallLayout, hex: string, composition?: string, size?: number[]) => {
  const legal = legalCompositions(layout)
  const id = legal.some((c) => c.id === composition) ? composition : legal[0].id
  return (renderElevation({ treatment: layout.replace('PD-', ''), composition: id, size: size || [40, 50], shadeHex: hex }) as { svg: string }).svg
}
const NEUTRAL = '#CDBCA6'
export const wallCode = (layout: WallLayout) => layout.replace('PD-', '')

/** The approved drawing of a treatment, from the studio's private Main Wall files. */
export function ApprovedLayout({ layout }: { layout: WallLayout }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, show] = useState(false)
  return (
    <>
      <button onClick={() => { show(true); dialog.current?.showModal() }}>פתיחת הפריסה המאושרת · <bdi dir="ltr">{wallCode(layout)}</bdi></button>
      <dialog ref={dialog} className="mb-full st-layout" aria-label={'הפריסה המאושרת: ' + WALL_LAYOUTS[layout].name} onClose={() => show(false)}>
        <button aria-label="סגירה" onClick={() => dialog.current?.close()}><X size={20} /></button>
        <h4>{WALL_LAYOUTS[layout].name}</h4>
        {open && <PrivateImage guide="main-wall" name={wallCode(layout)} alt={WALL_LAYOUTS[layout].name} />}
        <p>{WALL_LAYOUTS[layout].description}</p>
        <ul>
          {legalCompositions(layout).map((c) => <li key={c.id}>{c.name}{c.status === 'conditional' ? ' · בתנאי שמתאים למקום הפנוי' : ''}</li>)}
          <li>ללא תמונות</li>
        </ul>
      </dialog>
    </>
  )
}

/** The main wall: treatment, legal composition, moulding and the four shades. Everything here travels to the package draft. */
export function WallPanel({ b, update }: { b: Board; update: (v: Partial<Board>) => void }) {
  const [editing, edit] = useState<number | null>(null)
  const shades = b.shades || []
  const hex = shades[0]?.hex || NEUTRAL
  const legal = b.wallLayout ? legalCompositions(b.wallLayout) : []
  const composition = legal.find((c) => c.id === b.composition)
  const open = b.wallLayout ? compositionIssues(b) : []
  const room = { H: (b.roomHeight || 240) / 100, L: b.roomWidth / 100, W: 3.5, P: 2 * (b.roomWidth / 100 + 3.5) }
  const paint = b.wallLayout ? paintPlan(b.wallLayout, room) : null
  const suggested = familyShades(b.scale)
  const save = (i: number, s: WallShade) => {
    update({ shades: i < shades.length ? shades.map((x, j) => (j === i ? s : x)) : [...shades, s] })
    edit(null)
  }
  function chooseLayout(layout?: WallLayout) {
    const keep = layout && (b.composition === NO_PICTURES || legalCompositions(layout).some((c) => c.id === b.composition))
    update({
      wallLayout: layout,
      composition: keep ? b.composition : undefined,
      compositionSize: keep ? b.compositionSize : undefined,
      cornice: canHaveCornice(layout) ? b.cornice : undefined,
    })
  }
  return (
    <section className="st-card" id="db-wall" aria-label="הקיר המרכזי וגווני הקיר">
      <div className="st-head"><h3>הקיר המרכזי וטיפולי קיר</h3>{b.wallLayout && <ApprovedLayout layout={b.wallLayout} />}</div>
      <p>שמונה טיפולי הקיר המאושרים. הבחירה נעשית כאן בלבד, והלקוחות מקבלים את מה שנקבע.</p>
      <div className="db-walls" role="group" aria-label="טיפול הקיר">
        {layouts.map((k) => (
          <button key={k} aria-pressed={b.wallLayout === k} onClick={() => chooseLayout(b.wallLayout === k ? undefined : k)}>
            <span aria-hidden dangerouslySetInnerHTML={{ __html: sketch(k, hex) }} />
            {WALL_LAYOUTS[k].name}
          </button>
        ))}
      </div>
      {b.wallLayout && (
        <>
          <p>{WALL_LAYOUTS[b.wallLayout].description}</p>
          <div className="db-fields">
            <label>
              קומפוזיציית תמונות
              <select value={composition?.id || (b.composition === NO_PICTURES ? NO_PICTURES : '')} onChange={(e) => update({ composition: e.target.value || undefined, compositionSize: undefined })}>
                <option value="">לא נקבע</option>
                {legal.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.status === 'conditional' ? ' (בתנאי שמתאים למקום הפנוי)' : ''}</option>
                ))}
                <option value={NO_PICTURES}>ללא תמונות</option>
              </select>
            </label>
            {composition && composition.sizes.length > 1 && (
              <label>
                מידת התמונות
                <select value={(b.compositionSize || []).join('x')} onChange={(e) => update({ compositionSize: e.target.value ? e.target.value.split('x').map(Number) : undefined })}>
                  <option value="">ברירת המחדל</option>
                  {composition.sizes.map((s) => <option key={s.join('x')} value={s.join('x')}>{s.join('×')}</option>)}
                </select>
              </label>
            )}
          </div>
          {composition?.status === 'conditional' && (
            <label className="db-check" data-composition-check>
              <input type="checkbox" checked={!open.length} onChange={(e) => update({ compositionReviewed: e.target.checked ? compositionKey(b) : undefined })} />
              בדקתי התאמת מידות, מקום פנוי, בטיחות ועומס חזותי
            </label>
          )}
          {composition && <p>תחתית הקומפוזיציה ב־{/^(C02|C03)$/.test(composition.id) ? 140 : 130} ס״מ מהרצפה, 10 ס״מ בין המסגרות, במרכז המקטע הפנוי. מידות החוץ לפי המוצר שנבחר.</p>}
          {canHaveCornice(b.wallLayout) && (
            <label className="db-check">
              <input type="checkbox" checked={!!b.cornice} onChange={(e) => update({ cornice: e.target.checked || undefined })} />
              קרניז על קו הצבע (מתאים לכפרי ולווינטג׳)
            </label>
          )}
          {paint && (
            <p data-paint-estimate>
              אומדן צבע: {paint.area} מ״ר, {paint.litres} ליטר. לפי קיר ברוחב {b.roomWidth} ס״מ, גובה {b.roomHeight || 240} ס״מ ועומק חדר משוער של 350 ס״מ, לפני הפחתת פתחים.
            </p>
          )}
        </>
      )}
      <h3>גווני הקיר · <bdi dir="ltr">{shades.length} / 4</bdi></h3>
      <p>הראשון הוא הגוון המקורי של הסטודיו. שלושת הבאים הם החלופות ב־Mix &amp; Match.</p>
      <div className="db-shades">
        {shades.map((s, i) => (
          <div key={i} data-shade>
            <i style={{ background: s.hex }} />
            <strong>{i === 0 ? 'גוון ראשי' : 'חלופה ' + i}</strong>
            <span>{s.name || 'ללא שם'}</span>
            <bdi dir="ltr">{[s.code, s.hex].filter(Boolean).join(' · ')}</bdi>
            {s.code && findShade(s.code) && findShade(s.code)!.hex !== s.hex.toUpperCase() && <small data-shade-mismatch>ה־HEX שונה מזה שרשום לקוד הזה ({findShade(s.code)!.hex})</small>}
            <label className="db-check">
              <input type="checkbox" checked={!!s.verified} onChange={(e) => update({ shades: shades.map((x, j) => (j === i ? { ...x, verified: e.target.checked } : x)) })} />
              אומת מול המניפה
            </label>
            <div className="db-row">
              <button onClick={() => edit(editing === i ? null : i)} aria-expanded={editing === i}>עריכה</button>
              {i > 0 && <button onClick={() => { update({ shades: [s, ...shades.filter((_, j) => j !== i)] }); edit(null) }}>הפיכה לראשי</button>}
              <button onClick={() => { update({ shades: shades.filter((_, j) => j !== i) }); edit(null) }}>הסרה</button>
            </div>
          </div>
        ))}
      </div>
      <div className="db-row">
        {shades.length < 4 && <button className="dark" onClick={() => edit(shades.length)}>+ גוון</button>}
        {!shades.length && suggested.length > 0 && (
          <button onClick={() => update({ shades: suggested.map((s) => ({ ...s })) })}>ארבעת הגוונים המוצעים למשפחה</button>
        )}
      </div>
      {editing !== null && editing <= shades.length && (
        <ShadeForm key={editing} value={shades[editing]} taken={shades.filter((_, j) => j !== editing)} save={(s) => save(editing, s)} />
      )}
    </section>
  )
}

function ShadeForm({ value, taken, save }: { value?: WallShade; taken: WallShade[]; save: (s: WallShade) => void }) {
  const [draft, set] = useState<WallShade>(value || { name: '', code: '', hex: '' })
  const [note, notify] = useState('')
  const patch = (v: Partial<WallShade>) => { set((d) => ({ ...d, ...v })); notify('') }
  function lookup() {
    const found = findShade(draft.code || '')
    if (found) patch({ ...found })
    else notify('הקוד לא נמצא ברשימה. אפשר להזין את ה־HEX ידנית לפי המניפה.')
  }
  function submit() {
    if (!isHex(draft.hex)) return notify('יש להזין HEX בן שש ספרות, למשל #E2DDCD.')
    if (taken.some((s) => s.hex.toUpperCase() === draft.hex.toUpperCase())) return notify('הגוון הזה כבר נבחר ללוח.')
    const same = value && value.hex === draft.hex && (value.code || '') === (draft.code || '')
    save({ name: draft.name.trim(), hex: draft.hex.toUpperCase(), ...(draft.code?.trim() ? { code: draft.code.trim() } : {}), verified: same ? value.verified : false })
  }
  return (
    <section className="db-panel db-shade-form" aria-label="עריכת גוון">
      <div className="db-fields">
        <label>קוד נירלט<input dir="ltr" value={draft.code || ''} onChange={(e) => patch({ code: e.target.value })} /></label>
        <label>שם הגוון<input value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></label>
        <label>HEX<input dir="ltr" maxLength={7} value={draft.hex} onChange={(e) => patch({ hex: e.target.value.trim() })} /></label>
        <label>בחירת צבע<input type="color" value={isHex(draft.hex) ? draft.hex : NEUTRAL} onChange={(e) => patch({ hex: e.target.value.toUpperCase(), code: '' })} /></label>
      </div>
      <div className="db-row">
        <button disabled={!draft.code?.trim()} onClick={lookup}>איתור לפי קוד</button>
        <button className="dark" onClick={submit}>שמירת הגוון</button>
      </div>
      {note && <p role="alert">{note}</p>}
      <p>הגוונים ברשימה הגיעו מאתר חיצוני ולא מנירלט, ולכן כל גוון נכנס כ״לא אומת״ עד לבדיקה מול המניפה.</p>
      <div className="db-fan" role="group" aria-label="רשימת הגוונים">
        {FAN.map((s) => (
          <button key={s.code} aria-pressed={draft.code === s.code} title={s.name} onClick={() => patch({ ...s })}>
            <i style={{ background: s.hex }} /><bdi dir="ltr">{s.code}</bdi>
          </button>
        ))}
      </div>
    </section>
  )
}
