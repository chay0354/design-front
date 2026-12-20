import { FilePicker } from './FilePicker'
import { Plus, SlidersHorizontal, Search, ImageOff } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { Scout } from './Scout'
import { useRef, useState } from 'react'
import { Check, X, Heart } from 'lucide-react'
import { inspectLinks, useProductLibrary, type InspectedProduct } from '../components/admin/ProductIntake'
import { productKey } from '../utils/productKey'
import type { StudioItem } from '../pages/StudioPage'
import { SECTIONS } from '../data/themeProducts'
import { amounts, categories, states, type Product, type Review, type Status, type Workspace } from './model'

export type Add = (item: Partial<StudioItem>) => Promise<StudioItem>
export function Intake({
  minRating,
  pool,
  add,
  doc,
  change,
  library,
  patch,
}: {
  minRating: number
  pool: Product[]
  add: Add
  patch: (id: string, v: Partial<StudioItem>) => Promise<void>
  doc: Workspace
  change: (d: Workspace) => void
  library: boolean
}) {
  const used = useProductLibrary()
  const { uploadImage } = useData()
  const [panel, setPanel] = useState('')
  const [ranked, rank] = useState<string[]>([])
  const [status, filter] = useState<Status>(library ? 'approved' : 'pending')
  const [query, search] = useState('')
  const [supplier, shop] = useState('')
  const [cat, category] = useState('')
  const [price, max] = useState('')
  const [width, size] = useState('')
  const [rating, stars] = useState(library || !minRating ? '' : String(minRating))
  const [input, type] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, notify] = useState('')
  const [preview, show] = useState<InspectedProduct[]>([])
  const [id, select] = useState('')
  const [offset, move] = useState(0)
  const start = useRef(0)
  const matches = (ranked.length ? ranked.flatMap((id) => pool.filter((p) => p.id === id)) : pool).filter(
    (p) =>
      p.status === status &&
      (!cat || p.category === cat) &&
      (!supplier || p.supplier === supplier) &&
      (!price || (amounts(p) ?? Infinity) <= +price) &&
      (!width || (+p.width > 0 && +p.width <= +width)) &&
      (!rating || +p.rating >= +rating) &&
      [p.title, p.tags, p.supplier, p.note, p.variant, p.category]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const p = matches.find((x) => x.id === id) ?? matches[0]
  function edit(v: Partial<Review>) {
    if (!p) return
    const { status, category, tags, variant, size, width, rating, shipping, section, guide } = p
    change({
      ...doc,
      reviews: {
        ...doc.reviews,
        [p.id]: { status, category, tags, variant, size, width, rating, shipping, section, guide, ...v },
      },
    })
    if (v.status) select('')
  }
  async function inspect() {
    const links = [...new Set(input.match(/https?:\/\/[^\s,"<>]+/gi)?.map((x) => x.replace(/[).;\]]+$/, '')))]
    if (!links.length || links.length > 40) {
      notify('יש להדביק בין קישור אחד ל־40 קישורים')
      return
    }
    setBusy(true)
    show([])
    notify('')
    try {
      const found = await inspectLinks(links)
      const seen = new Set(pool.flatMap((p) => [p.productKey, productKey(p.url)]))
      const rows = found.filter((p) => {
        const key = p.key || productKey(p.url)
        if (seen.has(key) || !/^https?:\/\//i.test(p.url)) return false
        seen.add(key)
        return true
      })
      show(rows)
      notify('מוצרים חדשים לבדיקה · ' + rows.length + ' מתוך ' + links.length)
    } catch (e) {
      notify(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    setBusy(true)
    try {
      for (const r of preview) {
        await add({
          kind: 'product',
          title: r.suggestedName || r.title || r.url,
          image: r.image,
          url: r.url,
          productKey: r.key || productKey(r.url),
          supplier: r.supplier,
          price: [r.price, r.currency].filter(Boolean).join(' '),
          note: [r.dimensions, r.variants?.join(', '), r.available === false ? 'אזל מהמלאי' : '']
            .filter(Boolean)
            .join(' · '),
        })
        show((old) => old.filter((x) => x !== r))
      }
      type('')
      notify('המוצרים נוספו לתור הבדיקה')
      setPanel('')
      filter('pending')
    } catch (e) {
      notify(String(e))
    } finally {
      setBusy(false)
    }
  }
  const saved = JSON.stringify([query, supplier, cat, price, width, rating])
  return (
    <>
      <div className="db-utility">
        <button aria-expanded={panel==='links'} onClick={()=>setPanel(panel==='links'?'':'links')}><Plus size={17}/>הוספה</button>
        <button aria-expanded={panel==='scout'} onClick={()=>setPanel(panel==='scout'?'':'scout')}><Search size={16}/>חיפוש AI</button>
        <button aria-expanded={panel==='filters'} onClick={()=>setPanel(panel==='filters'?'':'filters')}><SlidersHorizontal size={16}/>מסננים{[query,supplier,cat,price,width,rating].some(Boolean)?' •':''}</button>
      </div>
      <div hidden={panel!=='scout'}><Scout pool={pool} add={add} rank={rank} /></div>
      {!!ranked.length && <button onClick={() => rank([])}>ביטול סינון חכם</button>}
      <section hidden={panel!=='links'} className="db-block db-panel">
        <h3>הוספת מוצרים מקישורים או מקובץ CSV</h3>
        <textarea
          value={input}
          onChange={(e) => type(e.target.value)}
          placeholder="הדביקו הודעת שיתוף או קישורים לספקים"
        />
        <FilePicker caption="בחירת קובץ CSV או טקסט"
          accept=".csv,.txt"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file) type(await file.text())
          }}
        />
        <button className="dark" disabled={busy} onClick={inspect}>
          {busy ? 'בתהליך…' : 'בדיקת קישורים וכפילויות'}
        </button>

        {preview.map((x) => (
          <div className="db-row" key={x.url}>
            {x.image && <img width="54" src={x.image} alt="" />}
            <span>
              {x.suggestedName || x.title || x.url} · {x.price || 'מחיר חסר'} {x.currency} {x.problem}{' '}
              {x.available === false ? 'אזל' : ''}
            </span>
            <button disabled={busy} onClick={() => show(preview.filter((y) => x !== y))}>
              הסרה
            </button>
          </div>
        ))}
        {!!preview.length && (
          <button disabled={busy} onClick={save}>
            אישור קליטה לתור
          </button>
        )}
      </section>
      {!!rating && <button onClick={()=>stars('')}>דירוג {rating} ומעלה · ביטול הסינון</button>}
      {message && <p role="alert">{message}</p>}
      <div className="db-states">
        {(Object.keys(states) as Status[]).map((s) => (
          <button
            key={s}
            aria-pressed={s === status}
            onClick={() => {
              setPanel('')
              filter(s)
              select('')
            }}
          >
            {states[s]} <span>{pool.filter((p) => p.status === s).length}</span>
          </button>
        ))}
      </div>
      <section className="db-block db-panel" hidden={panel!=='filters'}>
        <h3>חיפוש וסינון · {matches.length} מוצרים</h3>
        <div className="db-fields">
          <input placeholder="שם, צבע, סגנון או תגית" value={query} onChange={(e) => search(e.target.value)} />
          <select value={supplier} onChange={(e) => shop(e.target.value)}>
            <option value="">כל הספקים</option>
            {[...new Set(pool.map((p) => p.supplier).filter(Boolean))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select value={cat} onChange={(e) => category(e.target.value)}>
            <option value="">כל הקטגוריות</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            placeholder="מחיר מרבי במטבע המקור"
            type="number"
            value={price}
            onChange={(e) => max(e.target.value)}
          />
          <input placeholder="רוחב מרבי בס״מ" type="number" value={width} onChange={(e) => size(e.target.value)} />
          <input placeholder="דירוג מזערי" type="number" value={rating} onChange={(e) => stars(e.target.value)} />
        </div>
        <div className="db-row">
          <button
            onClick={() => {
              rank([])
              search('')
              shop('')
              category('')
              size('')
              stars('')
              max('')
            }}
          >
            ניקוי
          </button>
          <button onClick={() => change({ ...doc, searches: [...new Set([saved, ...doc.searches])].slice(0, 8) })}>
            שמירת החיפוש
          </button>
          {doc.searches.map((s) => {
            const v = JSON.parse(s)
            return (
              <button
                key={s}
                onClick={() => {
                  search(v[0])
                  shop(v[1])
                  category(v[2])
                  max(v[3])
                  size(v[4])
                  stars(v[5])
                }}
              >
                {v.filter(Boolean).join(' · ') || 'הכול'}
              </button>
            )
          })}
        </div>
      </section>
      {!p ? (
        <div className="db-empty">
          <h3>{!pool.length?'נתחיל במוצר הראשון':status==='pending'&&!pool.some(x=>x.status==='pending')?'סיימת לעבור על התור':'אין מוצרים בתצוגה הזו'}</h3>
          <p>{!pool.length?'אפשר להדביק קישור לחנות או לייבא קטלוג ספקים.':'אפשר להוסיף מוצרים או לעבור לרשימה אחרת.'}</p>
          {!panel&&<button className="dark" onClick={()=>setPanel('links')}><Plus size={17}/>הוספת מוצרים</button>}
        </div>
      ) : library && !id ? (
        <div className="db-grid">
          {matches.map((x) => (
            <button key={x.id} onClick={() => select(x.id)}>
              {x.image && <img src={x.image} loading="lazy" alt="" />}
              {x.title}
              <small>
                {x.category} · {x.price}
              </small>
            </button>
          ))}
        </div>
      ) : (
        <article className="db-card" key={p.id}>
          {library && <button onClick={() => select('')}>חזרה לספרייה</button>}
          <div
            className="db-photo"
            style={{ transform: 'translateX(' + offset + 'px) rotate(' + offset / 30 + 'deg)' }}
            onPointerDown={(e) => {
              start.current = e.clientX
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.clientX - start.current)
            }}
            onPointerCancel={() => move(0)}
            onPointerUp={(e) => {
              const dx = e.clientX - start.current
              move(0)
              if (Math.abs(dx) > 72) edit({ status: dx > 0 ? 'approved' : 'rejected' })
            }}
          >
            {p.image ? <img draggable={false} src={p.image} alt={p.title} /> : <span className="db-no-photo"><ImageOff size={26}/>תמונה חסרה</span>}
            {Math.abs(offset) > 55 && <strong>{offset > 0 ? 'אישור' : 'דחייה'}</strong>}
          </div>
          <div className="db-info">
          <div className="db-row db-title">
            <h3 dir="auto">{p.title}</h3>
            <span dir="auto">{p.price || 'מחיר חסר'}</span>
          </div>
          <p className="db-meta">
            {p.category} · {p.supplier || 'ספק חסר'} · {p.note || p.size || 'מידות חסרות'}
          </p>
          <div className="db-row actions">
            <button className="dark" onClick={() => edit({ status: 'approved' })}>
              <Check size={18} />
              אישור
            </button>
            <button onClick={() => edit({ status: 'maybe' })}>
              <Heart size={16} />
              אולי
            </button>
            <button onClick={() => edit({ status: 'rejected' })}>
              <X size={18} />
              דחייה
            </button>
          </div>
          <details>
            <summary>עריכת פרטים, תיוג והוראות</summary>
            <div className="db-fields">
              <label>
                העלאה או החלפת תמונה
                <FilePicker caption="בחירת תמונה"
                  accept="image/*"
                  disabled={busy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setBusy(true)
                    try {
                      await patch(p.id, { image: await uploadImage(file, 'product') })
                    } catch (err) {
                      notify(String(err))
                    } finally {
                      setBusy(false)
                    }
                  }}
                />
              </label>
              {(['title', 'price', 'supplier', 'url'] as const).map((field, i) => (
                <label key={field}>
                  {['שם מוצר', 'מחיר ומטבע', 'ספק', 'קישור'][i]}
                  <input
                    defaultValue={p[field]}
                    onBlur={async (e) => {
                      const v = e.target.value.trim()
                      if (p[field] === v) return
                      if (
                        field === 'url' &&
                        (!/^https?:\/\//i.test(v) ||
                          pool.some((x) => x.id !== p.id && productKey(x.url) === productKey(v)))
                      ) {
                        e.target.value = p.url
                        notify('קישור לא תקין או כפול')
                        return
                      }
                      try {
                        await patch(p.id, field === 'url' ? { url: v, productKey: productKey(v) } : { [field]: v })
                      } catch (err) {
                        notify(String(err))
                      }
                    }}
                  />
                </label>
              ))}
              <label>
                קטגוריה
                <select value={p.category} onChange={(e) => edit({ category: e.target.value })}>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                ברשימת הקנייה
                <select value={p.section} onChange={(e) => edit({ section: e.target.value as Review['section'] })}>
                  {SECTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {(
                [
                  ['tags', 'תגיות, צבע וסגנון'],
                  ['variant', 'וריאציה / קוד גוון'],
                  ['size', 'מידות'],
                  ['width', 'רוחב בס״מ'],
                  ['rating', 'דירוג'],
                  ['shipping', 'משלוח'],
                  ['guide', 'הוראות יישום מאומתות'],
                ] as const
              ).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input value={p[k]} onChange={(e) => edit({ [k]: e.target.value })} />
                </label>
              ))}
            </div>
          </details>
          {/^https?:\/\//.test(p.url) && (
            <a href={p.url} target="_blank" rel="noreferrer">
              מעבר למוצר אצל הספק ↗
            </a>
          )}
          <p>{used.get(productKey(p.url))?.usedIn.join(' · ')}</p>
          </div>
        </article>
      )}
    </>
  )
}
