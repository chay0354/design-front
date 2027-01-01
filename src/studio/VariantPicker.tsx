import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { apiFetch } from '../utils/backend'
import { useData } from '../contexts/DataContext'
import { productKey } from '../utils/productKey'
import { FilePicker } from './FilePicker'
import { categories, classify, type Product, type ProductFacts, type Review, type Status, type Workspace } from './model'
import type { Add } from './Intake'
import type { StudioItem } from '../pages/StudioPage'

/**
 * "בחירת דגם ועיבוד תמונה" (studio › ספרייה › אוצרות פריטים):
 * one product link → its models as thumbnails → the chosen model's photo processed
 * onto white → the item saved to the library with its SKU, model name, color, size,
 * both photos and an affiliate link to that exact model.
 */

export type Model = { skuId: string; name: string; color: string; size: string; image: string; price: string; available: boolean | null; currency?:string; deliveryIsrael?:boolean }
type Variants = {
  url: string
  productId: string
  title: string
  price: string
  currency: string
  images: string[]
  variants: Model[]
  category: string
  sources: { detail: string; variants: string }
  notes: string[]
}
type Processed = { original: string; processed: string; method: string }
type LinkCheck = { source: string; affiliateLink: string; status: string; message?: string; keepsVariant: boolean | null }
type Tags = { category: string; styles: string[]; colors: string[]; materials: string[]; tags: string[]; location: string[] }

const METHOD: Record<string, string> = {
  white: 'תמונת הספק כבר על רקע לבן: מורכזה בלבד',
  segment: 'המוצר בודד מהרקע והונח על לבן, ללא שינוי במוצר',
  plain: 'הרקע האחיד הוסר והוחלף בלבן, ללא שינוי במוצר',
  upload: 'תמונה שהועלתה ידנית',
}

export function linkLine(link: LinkCheck | null, skuId: string) {
  if (!link) return 'קישור Affiliate ייווצר עם הבחירה'
  if (link.status === 'failed') return 'לא נוצר קישור Affiliate: ' + (link.message || 'המוצר אינו בתוכנית השותפים')
  if (link.status === 'skipped') return 'ספק שאינו AliExpress: נשמר קישור המקור'
  if (!skuId) return 'קישור Affiliate למוצר (ללא דגם מסוים)'
  if (link.keepsVariant === true) return 'קישור Affiliate לדגם שנבחר · ההפניה נבדקה ושומרת על הדגם'
  return 'קישור Affiliate לדגם שנבחר · לא אומת שההפניה שומרת על הדגם, ולכן ברשימת הקניות תופיע הנחיה לבחור את הדגם'
}

export function VariantPicker({
  add,
  patch,
  doc,
  change,
  item,
  close,
}: {
  add: Add
  patch: (id: string, v: Partial<StudioItem>) => Promise<void>
  doc: Workspace
  change: (d: Workspace) => void
  /** Choosing a model for a product already in the library. */
  item?: Product
  close?: () => void
}) {
  const { uploadImage } = useData()
  const [url, setUrl] = useState(item?.url || '')
  const [data, setData] = useState<Variants | null>(null)
  const [model, setModel] = useState<Model | null>(null)
  const [source, setSource] = useState('')
  const [photo, setPhoto] = useState<Processed | null>(null)
  const [link, setLink] = useState<LinkCheck | null>(null)
  const [tags, setTags] = useState<Tags | null>(null)
  const [title, setTitle] = useState(item?.title || '')
  const [manual, setManual] = useState({ name: '', color: '', size: '' })
  const [category, setCategory] = useState(item?.category || '')
  const [board, setBoard] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [busy, setBusy] = useState('')
  const [message, notify] = useState('')
  const run = useRef(0)

  async function load() {
    if (!/^https?:\/\//i.test(url.trim())) return notify('יש להדביק קישור מוצר')
    setBusy('מייבא דגמים…')
    notify('')
    setData(null)
    setModel(null)
    setPhoto(null)
    setLink(null)
    setTags(null)
    try {
      const result = await apiFetch<Variants>('/api/admin/products/variants', { body: { url: url.trim() } })
      setData(result)
      if (!title) setTitle(result.title)
      if (result.variants.length === 1) void choose(result.variants[0], result)
      else if (!result.variants.length && result.images.length) void choose(null, result)
    } catch (e) {
      notify(String(e))
    } finally {
      setBusy('')
    }
  }
  useEffect(() => {
    if (item?.url) void load()
    // Only when opened for a library item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** A model was chosen: best photo → processed photo, affiliate link and tags, in the background. */
  async function choose(next: Model | null, base = data) {
    if (!base) return
    const ticket = ++run.current
    setModel(next)
    setPhoto(null)
    setTags(null)
    setLink(null)
    notify('')
    setBusy('בוחר ומעבד את התמונה…')
    try {
      const { image } = next?.image?{image:next.image}:await apiFetch<{ image: string }>('/api/admin/products/pick-image', { body: { images: base.images, variantImage: '' } })
      if (ticket !== run.current) return
      setSource(image)
      const [processed, affiliate] = await Promise.all([
        process(image, next, base, ticket),
        apiFetch<LinkCheck>('/api/admin/products/variant-link', { body: { url: base.url, skuId: next?.skuId || '' } }).catch(() => null),
      ])
      if (ticket !== run.current) return
      setLink(affiliate)
      const tagged = await apiFetch<Tags>('/api/admin/products/tags', {
        body: { title: base.title, variant: next?.name || '', image: processed?.processed || image, categories },
      }).catch(() => null)
      if (ticket !== run.current) return
      setTags(tagged)
      if (tagged?.category && !category) setCategory(tagged.category)
    } catch (e) {
      if (ticket === run.current) notify(String(e))
    } finally {
      if (ticket === run.current) setBusy('')
    }
  }
  async function process(image: string, next = model, base = data, ticket = run.current) {
    try {
      const result = await apiFetch<Processed>('/api/admin/products/process-image', { body: { url: image, label: [base?.title, next?.name].filter(Boolean).join(' · ') } })
      if (ticket === run.current) setPhoto(result)
      return result
    } catch (e) {
      if (ticket === run.current) {
        setPhoto(null)
        notify(String(e))
      }
      return null
    }
  }

  const variantName = model?.name || manual.name
  const color = model?.color || manual.color
  const size = model?.size || manual.size
  const ready = Boolean(data && (photo || source))

  async function save(status: Status) {
    if (!data) return
    setBusy('שומר…')
    try {
      const skuId = model?.skuId || ''
      const shopLink = link?.source || data.url
      const facts: ProductFacts = {
        productId: data.productId,
        skuId,
        variantName,
        variantColor: color,
        variantSize: size,
        variantImage: model?.image || '',
        variantPrice: model?.price || '',
        originalImage: photo?.original || source,
        processedImage: photo?.processed || '',
        imageMethod: photo?.method || '',
        imageState: photo ? 'done' : 'failed',
        sourceUrl: url.trim(),
        affiliateLink: link?.affiliateLink || '',
        linkStatus: link?.status || '',
        linkKeepsVariant: link?.keepsVariant === true ? 'yes' : link?.keepsVariant === false ? 'no' : '',
        supplierImages: data.images.join('\n').slice(0, 1200),
        currency: model?model.currency||'':data.currency,
        availability:model?.available===true?'in':model?.available===false?'out':'',
        marketDelivery:model?.deliveryIsrael===true?'verified_match':'',
        checkedAt:new Date().toISOString(),
        source: 'בחירת דגם',
      }
      const fields: Partial<StudioItem> = {
        kind: 'product',
        title: title.trim() || data.title,
        url: shopLink,
        productKey: data.productId && skuId ? `aliexpress:${data.productId}:${skuId}` : productKey(shopLink),
        supplier: data.productId ? 'AliExpress' : item?.supplier || '',
        image: photo?.processed || source,
        price: model ? (model.price&&model.currency?[model.price,model.currency].join(' '):'') : (data.variants.length?'':[data.price,data.currency].filter(Boolean).join(' ')),
        facts,
      }
      const sameSku=item&&(!item.facts?.skuId&&!doc.boards.some(b=>b.pieces.some(x=>x.id===item.id)||b.options.some(x=>x.id===item.id))||item.facts?.skuId===skuId)
      let id = sameSku?item!.id:''
      let saved: StudioItem | null = null
      if (sameSku) await patch(item!.id, fields)
      else {
        saved = await add(fields)
        id = saved.id
      }
      const baseline = doc.reviews[id] ?? classify((saved || item) as StudioItem)
      const review: Review = {
        ...baseline,
        status,
        feedback:[{at:new Date().toISOString(),version:'PD-DNA-1.4-PRELAUNCH09',kind:'variant',sku:skuId,before:{sku:item?.facts?.skuId,image:item?.image},after:{sku:skuId,image:fields.image,status}},...(baseline.feedback||[])].slice(0,25) as Review['feedback'],
        category: category || baseline.category,
        variant: [variantName, color].filter((x, i, all) => x && all.indexOf(x) === i).join(' · '),
        size: size || baseline.size,
        colorTags: (tags?.colors || []).join(', ') || baseline.colorTags,
        styleTags: (tags?.styles || []).join(', ') || baseline.styleTags,
        materialTags: (tags?.materials || []).join(', ') || baseline.materialTags,
        locationTags: (tags?.location || []).join(', ') || baseline.locationTags,
        tags: [...new Set([...(baseline.tags || '').split(',').map((x) => x.trim()), ...(tags?.tags || [])].filter(Boolean))].join(', '),
      }
      const boards = board
        ? doc.boards.map((b) => (b.id === board && !b.options.some((o) => o.id === id) ? { ...b, options: [...b.options, { id, approved: status === 'approved' }] } : b))
        : doc.boards
      change({ ...doc, boards, reviews: { ...doc.reviews, [id]: review } })
      notify(status === 'approved' ? 'נשמר בספרייה' + (board ? ' ונוסף לקולקציה' : '') : status==='rejected'?'נשמר ברשימת נדחו':'נשמר ברשימת "אולי"')
      // Keep the listing open to decide additional real variants independently.
      if(data.variants.length<=1){if(item)close?.();else reset(true)}
    } catch (e) {
      notify(String(e))
    } finally {
      setBusy('')
    }
  }
  function reset(keepMessage = false) {
    run.current++
    setUrl('')
    setData(null)
    setModel(null)
    setPhoto(null)
    setSource('')
    setLink(null)
    setTags(null)
    setTitle('')
    setManual({ name: '', color: '', size: '' })
    setCategory('')
    if (!keepMessage) notify('')
  }

  const gallery = [...new Set([model?.image, ...(data?.images || [])].filter(Boolean) as string[])]
  return (
    <section className="vp" aria-label="בחירת דגם ועיבוד תמונה">
      <p className="vp-crumbs">ספרייה / אוצרות פריטים</p>
      <h3>בחירת דגם ועיבוד תמונה</h3>
      <p className="vp-sub">אותו מוצר, כמה דגמים. בחרי את הדגם המדויק שייכנס לספרייה.</p>

      <div className="vp-box">
        <label className="vp-label" htmlFor="vp-url">הדבקת קישור מוצר</label>
        <div className="vp-paste">
          <input id="vp-url" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="aliexpress.com/item/…" onKeyDown={(e) => e.key === 'Enter' && void load()} />
          <button className="vp-primary" disabled={!!busy} onClick={() => void load()}>ייבוא דגמים</button>
        </div>
        {data && (
          <>
            <p className="vp-label">{data.variants.length ? 'הדגמים שנמצאו בקישור' : 'לא נמצאו דגמים בקישור'}</p>
            {data.variants.length > 0 ? (
              <div className="vp-models">
                {data.variants.map((v) => (
                  <button key={v.skuId || v.name} aria-pressed={model?.skuId === v.skuId && model?.name === v.name} disabled={v.available === false} onClick={() => void choose(v)}>
                    {model === v && <Check className="vp-check" size={16} aria-hidden />}
                    {v.image ? <img src={v.image} alt="" loading="lazy" /> : <span className="vp-noimg" />}
                    <span>{v.name}</span>
                    {v.available === false && <small>אזל</small>}
                  </button>
                ))}
              </div>
            ) : (
              <div className="vp-manual">
                <p>אפשר לבחור תמונה ולכתוב את פרטי הדגם ידנית.</p>
                <input placeholder="שם הדגם כפי שמופיע אצל הספק" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} />
                <input placeholder="צבע" value={manual.color} onChange={(e) => setManual({ ...manual, color: e.target.value })} />
                <input placeholder="מידה" value={manual.size} onChange={(e) => setManual({ ...manual, size: e.target.value })} />
              </div>
            )}
            {data.notes.length > 0 && <ul className="vp-notes">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </>
        )}
      </div>

      {data && (source || busy) && (
        <>
          <h4>תמונת המוצר</h4>
          <p className="vp-sub">עיבוד אוטומטי לפני הצגה בבילדר. אפשר גם לבחור תמונה אחרת או לעבד ידנית.</p>
          <div className="vp-photos">
            <figure className="vp-box">
              <figcaption>תמונת הספק</figcaption>
              {source ? <img src={source} alt="תמונת הספק" /> : <span className="vp-wait" />}
              <div className="vp-row">
                <button disabled={!!busy || !gallery.length} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>החלפת תמונה</button>
                {source && <a href={photo?.original || source} target="_blank" rel="noreferrer">צפייה במקור ↗</a>}
              </div>
              {choosing && (
                <div className="vp-gallery">
                  {gallery.map((g) => (
                    <button key={g} aria-pressed={g === source} onClick={() => { setChoosing(false); setSource(g); setBusy('מעבד…'); void process(g).finally(() => setBusy('')) }}>
                      <img src={g} alt="" loading="lazy" />
                    </button>
                  ))}
                  <FilePicker
                    caption="העלאת תמונה"
                    accept="image/*"
                    disabled={!!busy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setChoosing(false)
                      setBusy('מעלה…')
                      try {
                        const uploaded = await uploadImage(file, 'product')
                        setSource(uploaded)
                        setPhoto({ original: uploaded, processed: uploaded, method: 'upload' })
                      } catch (err) {
                        notify(String(err))
                      } finally {
                        setBusy('')
                      }
                    }}
                  />
                </div>
              )}
            </figure>
            <figure className="vp-box">
              <figcaption>תמונה מעובדת</figcaption>
              {photo ? <img src={photo.processed} alt="תמונה מעובדת" /> : <span className="vp-wait">{busy || 'לא עובדה'}</span>}
              <button disabled={!!busy || !source} onClick={() => { setBusy('מעבד…'); void process(source).finally(() => setBusy('')) }}>עיבוד מחדש</button>
              {photo && <small>{METHOD[photo.method] || ''}</small>}
            </figure>
          </div>
        </>
      )}

      {ready && data && (
        <>
          <h4>הפריט לשמירה בספרייה</h4>
          <article className="vp-box vp-item">
            <img src={photo?.processed || source} alt="" />
            <div>
              <input className="vp-title" aria-label="שם הפריט" value={title} onChange={(e) => setTitle(e.target.value)} />
              <p className="vp-meta">{[color || variantName, size].filter(Boolean).join(' · ') || 'דגם לא נבחר'}{model?.price || data.price ? ' · ' + (model?.price || data.price) + ' ' + data.currency : ''}</p>
              <p className="vp-link">{linkLine(link, model?.skuId || '')}</p>
              <details className="vp-tags" open={!!tags}>
                <summary>תיוג {tags ? '(הוצע אוטומטית, אפשר לערוך)' : busy ? '· מתייג…' : ''}</summary>
                <label>קטגוריה<select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">לפי זיהוי</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
                {(['colors', 'styles', 'materials', 'tags'] as const).map((k, i) => (
                  <label key={k}>{['צבעים', 'סגנונות', 'חומרים', 'תגיות'][i]}
                    <input value={(tags?.[k] || []).join(', ')} onChange={(e) => setTags({ ...(tags || { category: '', styles: [], colors: [], materials: [], tags: [], location: [] }), [k]: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
                  </label>
                ))}
                {!item && doc.boards.length > 0 && (
                  <label>הוספה לקולקציה<select value={board} onChange={(e) => setBoard(e.target.value)}><option value="">ספרייה כללית בלבד</option>{doc.boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
                )}
              </details>
              <div className="vp-actions">
                <button className="vp-primary" disabled={!!busy} onClick={() => void save('approved')}>אישור לספרייה</button>
                <button disabled={!!busy} onClick={() => void save('maybe')}>אולי</button>
                <button disabled={!!busy} onClick={() => void save('rejected')}>לא</button>
              </div>
            </div>
          </article>
        </>
      )}
      {(message || busy) && <p role="status" className="vp-status">{busy || message}</p>}
    </section>
  )
}
