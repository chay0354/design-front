import { FilePicker } from './FilePicker'
import { Plus, SlidersHorizontal, Search } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { Scout } from './Scout'
import { StudioPhoto } from './StudioPhoto'
import { productText, localMatches, proposedItems, alternativeMatches, type AlternativeSearch } from './search'
import { useEffect, useRef, useState } from 'react'
import { isLighting, lightingMissing, warmLightNote } from './lighting'
import { FACTS_BY_CATEGORY, FACT_LABEL } from './moodboard'
import { apiFetch } from '../utils/backend'
import { VariantPicker } from './VariantPicker'
import { Check, X, Heart } from 'lucide-react'
import { inspectLinks, useProductLibrary, type InspectedProduct } from '../components/admin/ProductIntake'
import { productKey } from '../utils/productKey'
import type { StudioItem } from '../pages/StudioPage'
import { SECTIONS } from '../data/themeProducts'
import { STYLE_HE, stars as onFive } from './curation'
import { amounts, categories, states, factFields, classify, requiresVerification, supplierVerificationMissing, type Product, type Review, type Status, type Workspace } from './model'

export type Add = (item: Partial<StudioItem>) => Promise<StudioItem>
export function Intake({
  minRating,
  rules,
  pool,
  add,
  doc,
  change,
  library,
  patch,
  refresh,
  saving = false,
  saveError = '',
  retrySave,
}: {
  refresh?: () => Promise<void>
  saving?: boolean
  saveError?: string
  retrySave?: () => void
  minRating: number
  rules?:Record<string,{rating:number,purchases:number,width:number}>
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
  const [ranked, rank] = useState<string[] | null>(null)
  const [verifyOnly,setVerifyOnly]=useState(false)
  const [status, filter] = useState<Status>(library ? 'approved' : 'pending')
  const [query, search] = useState('')
  const [supplier, shop] = useState('')
  const [cat, category] = useState('')
  const [price, max] = useState('')
  const [width, size] = useState('')
  const [minWidth,setMinWidth]=useState('')
  const [purchases,setPurchases]=useState('')
  const [bulk,setBulk]=useState(false)
  const [checked,setChecked]=useState<string[]>([])
  const [tag,setTag]=useState('')
  const [currency,setCurrency]=useState('ILS')
  const [suggestions,setSuggestions]=useState(false)
  const [existingSearch,setExistingSearch]=useState('')
  const [existingPanel,setExistingPanel]=useState(false)
  const existingProducts=[...used.values()].filter(entry=>!pool.some(p=>p.productKey===entry.key||productKey(p.url)===entry.key))
  const existingMatches=existingProducts.filter(entry=>[entry.item.name,entry.item.supplier,entry.usedIn.join(' ')].join(' ').toLowerCase().includes(existingSearch.trim().toLowerCase()))
  async function reuse(entry:typeof existingProducts[number]){
    setBusy(true)
    try{
      const x=entry.item
      await add({kind:'product',title:x.name,url:x.link,productKey:entry.key,supplier:x.supplier||'',image:x.image==='/assets/packages/item-decor.svg'?'':x.image||'',price:x.price==null?'':String(x.price),facts:{dimensions:x.dimensions||'',variants:x.variant?.name||'',source:'ספריית חבילות קיימות'},note:[x.notes,x.variant?.name,'נמצא בחבילות: '+entry.usedIn.join(', ')].filter(Boolean).join(' · ')})
      notify('המוצר הועבר לתור הבדיקה ללא שינוי בחבילות הקיימות');filter('pending');rank(null)
    }catch(e){notify(String(e))}finally{setBusy(false)}
  }

  // Products the builder found get their catalog photo in the background before review.
  const PREPARE_SINCE = '2026-12-27T00:00:00.000Z'
  const waitingPhotos = pool.filter((x) => x.kind === 'product' && !x.facts?.sugBy && !x.facts?.imageState && x.createdAt >= PREPARE_SINCE && (x.image || /aliexpress\./i.test(x.url))).length
  const [preparing, setPreparing] = useState(false)
  useEffect(() => {
    if (library || !waitingPhotos || preparing) return
    let active = true
    setPreparing(true)
    apiFetch<{ done: number; failed: number; remaining: number }>('/api/admin/studio/prepare', { body: { limit: 3 } })
      .then(async (r) => { if (r.done || r.failed) await refresh?.() })
      .catch(() => undefined)
      .finally(() => { if (active) setPreparing(false) })
    return () => { active = false }
    // Runs again while products are still waiting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, waitingPhotos])
  const [rating, stars] = useState(library || !minRating ? '' : String(minRating))
  const [input, type] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, notify] = useState('')
  const [preview, show] = useState<InspectedProduct[]>([])
  const [id, select] = useState('')
  const swipe = useRef<{x:number;y:number}|null>(null)
  const [photo,showPhoto]=useState('')
  const imageDialog=useRef<HTMLDialogElement>(null)
  const [approval, setApproval] = useState<{ id: string; phase: 'saving' | 'saved' | 'failed'; missing: string[]; links: number } | null>(null)
  const matches = (ranked !== null ? ranked.flatMap((id) => pool.filter((p) => p.id === id)) : suggestions ? proposedItems(pool) : pool).filter(
    (p) =>
      p.status === status && (status!=='pending'||requiresVerification(p)===verifyOnly) &&
      (!cat || p.category === cat || p.extraCategories?.split(',').map(x=>x.trim()).includes(cat)) &&
      (!supplier || p.supplier === supplier) &&
      (!price || ((p.facts?.currency || (/₪|ILS/.test(p.price)?'ILS':/USD|\$/.test(p.price)?'USD':/EUR|€/.test(p.price)?'EUR':''))===currency && (amounts(p) ?? Infinity) + (p.facts?.shippingCost?.trim() ? Number(p.facts.shippingCost) : Infinity) <= +price)) &&
      (!minWidth || Number(p.width)>=+minWidth) &&
      (!purchases || Number(p.facts?.purchases)>=+purchases) &&
      (!width || (+p.width > 0 && +p.width <= +width)) &&
      (!rating || onFive(p.rating) >= +rating) &&
      (!query.trim() || productText(p).toLowerCase().includes(query.trim().toLowerCase()) || localMatches(query,[p]).length>0),
  )
  const pendingApproval=approval&&approval.phase!=='saved'&&!library?pool.find(x=>x.id===approval.id):undefined
  const p = pendingApproval ?? matches.find((x) => x.id === id) ?? matches[0]
  useEffect(()=>{if(!library&&p&&p.id!==id)select(p.id)},[p?.id,id])
  // Fields that matter for this kind of product come first, under the name that fits it.
  const firstFacts = FACTS_BY_CATEGORY[p?.category || ''] || ['height', 'depth', 'material']
  const factInput = ([k, label]: typeof factFields[number]) => p && (
    <label key={k}>{FACT_LABEL[p.category]?.[k] || label}<input key={p.id + k + (p.facts?.[k] || '')} defaultValue={p.facts?.[k] || ''} onBlur={async (e) => { const v = e.target.value.trim(); if (v !== (p.facts?.[k] || '')) try { await patch(p.id, { facts: { [k]: v } }) } catch (err) { notify(String(err)) } }} /></label>
  )
  // One decision can always be taken back at once, and a rejection may get a short reason.
  const [last, remember] = useState<{ id: string; title: string; status: Status; before?: Review } | null>(null)
  function takeBack() {
    if (!last) return
    const reviews = { ...doc.reviews }
    if (last.before) reviews[last.id] = last.before
    else delete reviews[last.id]
    change({ ...doc, reviews })
    setApproval(null)
    remember(null)
    select(last.id)
  }
  const [reasonDone,finishReason]=useState('')
  function edit(v: Partial<Review>) {
    if (!p) return
    const baseline = doc.reviews[p.id] ?? classify(p)
    const feedback = {at:new Date().toISOString(),version:'PD-DNA-1.4-PRELAUNCH09',kind:v.status?'decision' as const:v.excludedCollections?'scope' as const:'tags' as const,sku:p.facts?.skuId, before:Object.fromEntries(Object.keys(v).map(k=>[k,baseline[k as keyof Review]])),after:v as Record<string,unknown>}
    if (v.status) {finishReason('');remember({ id: p.id, title: p.title, status: v.status, before: doc.reviews[p.id] })}
    change({
      ...doc,
      reviews: {
        ...doc.reviews,
        [p.id]: { ...baseline, ...v, feedback:[feedback,...(baseline.feedback||[])].slice(0,25) },
      },
    })
    if (v.status) select('')
  }
  // AD-01..04: one "אישור" = one library record with suggested tags, an explicit result, no duplicates, nothing invented.
  // A retry starts while the previous error is still shown: only a new error, or a finished save, settles it.
  const errorAtStart = useRef('')
  const [errorSeen, seeError] = useState(0)
  useEffect(() => { if (saveError) seeError((n) => n + 1) }, [saveError])
  useEffect(() => {
    if (!approval || approval.phase !== 'saving') return
    if (!saving && !saveError) setApproval({ ...approval, phase: 'saved' })
    else if (saveError && String(errorSeen) !== errorAtStart.current) setApproval({ ...approval, phase: 'failed' })
  }, [saving, saveError, approval, errorSeen])
  const startSaving = (next: NonNullable<typeof approval>) => {
    errorAtStart.current = saveError ? String(errorSeen) : '-'
    setApproval({ ...next, phase: 'saving' })
  }
  function approve() {
    if (!p || approval?.phase === 'saving') return
    const key = p.productKey || productKey(p.url)
    const twin = pool.find((x) => x.id !== p.id && x.status === 'approved' && key && (x.productKey || productKey(x.url)) === key && (x.facts?.skuId||'')===(p.facts?.skuId||''))
    const missing = [!p.price && 'מחיר', !(p.width || p.size) && 'מידות', !p.supplier && 'ספק', !p.rating && 'דירוג', ...lightingMissing(p)].filter(Boolean) as string[]
    const links = Math.max(p.themeKeys?.length || 0, ((key && used.get(key)?.usedIn) || []).length)
    if (twin) {
      notify('המוצר כבר קיים בספרייה (' + twin.title + '). לא נוצרה כפילות.')
      select(twin.id)
      return
    }
    if (p.status === 'approved' && approval?.id === p.id && approval.phase === 'saving') return
    // Suggested tags fill only empty fields, from the product's own data and its package links (a suggestion, not a supplier fact).
    const suggested = classify(p)
    const fill: Partial<Review> = { status: 'approved' }
    for (const k of ['category', 'ageTags', 'genderTags', 'materialTags', 'size', 'width', 'variant', 'rating', 'shipping', 'section'] as const) {
      const cur = (doc.reviews[p.id] as Partial<Review> | undefined)?.[k] ?? p[k]
      if (!String(cur ?? '').trim() && String(suggested[k] ?? '').trim()) (fill as Record<string, unknown>)[k] = suggested[k]
    }
    // Packages that already use this product (same product key) suggest theme, age and gender.
    const usedIn = (key && used.get(key)?.usedIn) || []
    const fromPackages = usedIn.map((w) => {
      const [themeName, rest = ''] = w.split(' · ')
      const gender = /בנים/.test(rest) ? 'boy' : /בנות/.test(rest) ? 'girl' : /ניטרלי/.test(rest) ? 'unisex' : ''
      return { theme: /מוצרים קבועים/.test(themeName) ? '' : themeName, age: rest.match(/\d+-\d+/)?.[0] || '', gender }
    })
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].join(', ')
    const theme = uniq([...(p.themeKeys || []).map((k) => k.split(':')[2]), ...fromPackages.map((x) => x.theme)])
    if (!String(p.themeTags || '').trim() && theme) fill.themeTags = theme
    const reviewNow = (doc.reviews[p.id] || {}) as Partial<Review>
    if (!String(reviewNow.ageTags || fill.ageTags || '').trim()) { const a = uniq(fromPackages.map((x) => x.age)); if (a) fill.ageTags = a }
    if (!String(reviewNow.genderTags || fill.genderTags || '').trim()) { const g = uniq(fromPackages.map((x) => x.gender)); if (g) fill.genderTags = g }
    const keepId = p.id
    edit(fill)
    select(keepId)
    startSaving({ id: keepId, phase: 'saving', missing, links })
    notify('')
  }
  function findAlternative(mode:AlternativeSearch){
    if(!p)return
    const candidates=alternativeMatches(p,pool,mode)
    rank(candidates.map(x=>x.id));select('');setPanel('')
    search('');shop('');category('');max('');size('');stars('');setMinWidth('');setPurchases('')
    if(candidates.length&&!candidates.some(x=>x.status===status)) filter(candidates[0].status)
    notify(candidates.length?'נמצאו '+candidates.length+' חלופות בספרייה. אפשר לעבור בין מצבי האישור.':mode==='cheaper'?'לא נמצאה חלופה עם מחיר כולל משלוח נמוך יותר במטבע זהה.':mode==='color'?'לא נמצאה חלופה מתאימה עם תגית צבע שונה ומאומתת.':'לא נמצאו חלופות מתאימות בספרייה.')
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
          title: r.title || r.url,
          image: r.image,
          url: r.url,
          productKey: r.key || productKey(r.url),
          supplier: r.supplier,
          facts: r.facts,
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
  const saved = JSON.stringify([query, supplier, cat, price, width, rating,minWidth,purchases,currency])
  return (
    <>
      <div className="db-utility">
        <button aria-expanded={panel==='links'} onClick={()=>setPanel(panel==='links'?'':'links')}><Plus size={17}/>הוספה</button>
        <button aria-expanded={panel==='variant'} onClick={()=>setPanel(panel==='variant'?'':'variant')}><Plus size={17}/>דגם מקישור</button>
        <button aria-expanded={panel==='scout'} onClick={()=>setPanel(panel==='scout'?'':'scout')}><Search size={16}/>חיפוש AI</button>
        <button aria-expanded={panel==='filters'} onClick={()=>setPanel(panel==='filters'?'':'filters')}><SlidersHorizontal size={16}/>מסננים{[query,supplier,cat,price,width,rating].some(Boolean)?' •':''}</button>
      </div>
      {panel==='variant'&&<VariantPicker add={add} patch={patch} doc={doc} change={change}/>}
      {panel==='pick'&&p&&<VariantPicker key={p.id} item={p} add={add} patch={patch} doc={doc} change={change} close={()=>setPanel('')}/>}
      {!library&&waitingPhotos>0&&<p role="status" className="db-meta">{preparing?'מעבד תמונות קטלוג ברקע…':'ממתינים לעיבוד תמונה'} · {waitingPhotos} מוצרים</p>}
      <div hidden={panel!=='scout'}><Scout pool={pool} add={add} rank={rank} /></div>
      {ranked !== null && <div className="db-source-head" data-source="library"><span><strong>תוצאות מהספרייה שלך</strong> · {ranked.length} התאמות. אלה מוצרים שכבר נשמרו.</span><button onClick={() => rank(null)}>ביטול הסינון</button></div>}
      <section hidden={panel!=='links'} className="db-block db-panel">
        <h3>הוספת מוצרים מקישורים או מקובץ CSV</h3>
        <button aria-expanded={existingPanel} onClick={()=>setExistingPanel(!existingPanel)}>שימוש בספריית החבילות הקיימת · {existingProducts.length} מוצרים</button>
        {existingPanel&&<section className="db-block">
          <p>העברה לתור הבדיקה ללא שכפול וללא שינוי בחבילות קיימות.</p>
          <input placeholder="חיפוש בספריית החבילות" value={existingSearch} onChange={e=>setExistingSearch(e.target.value)}/>
          <p>{existingMatches.length} מוצרים זמינים · עד 40 בתצוגה זו</p>
          {existingMatches.slice(0,40).map(entry=><div className="db-row" key={entry.key}>
            {entry.item.image&&<StudioPhoto src={entry.item.image} alt="" />}
            <span>{entry.item.name}<small>{entry.usedIn.join(' · ')}</small></span>
            <button disabled={busy} onClick={()=>reuse(entry)}>העברה לבדיקה</button>
          </div>)}
        </section>}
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
      {last && last.id !== p?.id && (
        <div className="st-undo-bar" role="status">
          <span>״{last.title}״ · {last.status === 'approved' ? 'אוהבת, נשמר בספרייה' : last.status === 'rejected' ? 'לא אוהבת, לא יוצע שוב' : 'אולי, נשמר בצד'}</span>
          <button onClick={takeBack}>בטל</button>
          {last.status === 'rejected' && reasonDone!==last.id && <div className="st-reasons"><small>אפשר להוסיף סיבה:</small>{['לא בשפת Petite Dreams', 'לא רלוונטי לחבילה', 'לא לגיל', 'מידה', 'מחיר', 'איכות', 'צבע'].map((r) => <button key={r} aria-pressed={doc.reviews[last.id]?.reason === r} onClick={() => {const review=doc.reviews[last.id];if(review)change({...doc,reviews:{...doc.reviews,[last.id]:{...review,reason:r, feedback:[{at:new Date().toISOString(),version:'PD-DNA-1.4-PRELAUNCH09',kind:'decision',before:{reason:review.reason},after:{reason:r},reason:r},...(review.feedback||[])].slice(0,25) as Review['feedback']}}});finishReason(last.id)}}>{r}</button>)}</div>}
        </div>
      )}
      {approval && approval.id !== p?.id && (
        <p className="db-approval" aria-live="polite" data-approval={approval.phase}>
          {pool.find((x) => x.id === approval.id)?.title}:{' '}
          {approval.phase === 'saving' ? 'שומר בספרייה…' : approval.phase === 'saved' ? 'אושר ונשמר בספרייה (מסך ״ספרייה״)' + (approval.missing.length ? ' · חסר: ' + approval.missing.join(', ') : '') + '.' : 'השמירה נכשלה, האישור לא נשמר.'}
          {approval.phase === 'failed' && (
            <button type="button" onClick={() => { startSaving(approval); retrySave?.() }}>ניסיון חוזר</button>
          )}
        </p>
      )}
      <div className="db-states">
        {(Object.keys(states) as Status[]).map((s) => (
          <button
            key={s}
            aria-pressed={s === status}
            onClick={() => {
              setPanel('')
              filter(s)
              setVerifyOnly(false)
              select('')
            }}
          >
            {states[s]} <span>{pool.filter((p) => p.status === s&&(s!=='pending'||!requiresVerification(p))).length}</span>
          </button>
        ))}
        <button aria-pressed={verifyOnly&&status==='pending'} onClick={()=>{filter('pending');setVerifyOnly(true);select('');setPanel('');stars('')}}>דורש אימות <span>{pool.filter(requiresVerification).length}</span></button>
      </div>
      <section className="db-block db-panel" hidden={panel!=='filters'}>
        <h3>חיפוש וסינון · {matches.length} מוצרים</h3>
      {!library && status==='pending' && <button aria-pressed={suggestions} onClick={()=>{rank(null);setSuggestions(!suggestions)}}>מומלצים לפי אישורים ודחיות</button>}

        <div className="db-fields">
          <input placeholder="שם, צבע, סגנון או תגית" value={query} onChange={(e) => search(e.target.value)} />
          <select value={supplier} onChange={(e) => shop(e.target.value)}>
            <option value="">כל הספקים</option>
            {[...new Set(pool.map((p) => p.supplier).filter(Boolean))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select value={cat} onChange={(e) => {category(e.target.value);const rule=rules?.[e.target.value];if(rule){stars(rule.rating?String(rule.rating):'');setPurchases(rule.purchases?String(rule.purchases):'');size(rule.width?String(rule.width):'')}}}>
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
          <select aria-label="מטבע למחיר כולל" value={currency} onChange={e=>setCurrency(e.target.value)}>{['ILS','USD','EUR'].map(c=><option key={c}>{c}</option>)}</select>
          <input type="number" placeholder="רוחב מזערי בס״מ" value={minWidth} onChange={e=>setMinWidth(e.target.value)}/>
          <input type="number" placeholder="מספר רכישות מזערי" value={purchases} onChange={e=>setPurchases(e.target.value)}/>
          <input placeholder="רוחב מרבי בס״מ"  type="number" value={width} onChange={(e) => size(e.target.value)} />
          <input placeholder="דירוג מזערי" type="number" value={rating} onChange={(e) => stars(e.target.value)} />
        </div>
        <div className="db-row">
          <button
            onClick={() => {
              rank(null)
              search('')
              shop('')
              category('')
              size('')
              stars('')
              max('');setMinWidth('');setPurchases('');setSuggestions(false)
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
                  stars(v[5]);setMinWidth(v[6]||'');setPurchases(v[7]||'');setCurrency(v[8]||'ILS')
                }}
              >
                {v.filter(Boolean).join(' · ') || 'הכול'}
              </button>
            )
          })}
        </div>
      </section>
      {library && <div className="db-row"><button aria-pressed={bulk} onClick={()=>{setBulk(!bulk);setChecked([])}}>עריכה קבוצתית</button>{bulk&&<button onClick={()=>setChecked(matches.map(x=>x.id))}>בחירת כל {matches.length}</button>}</div>}
      {library && bulk && <section className="db-panel db-block"><div className="db-fields"><input placeholder="תגית להוספה" value={tag} onChange={e=>setTag(e.target.value)}/><button disabled={!tag.trim()||!checked.length} onClick={()=>{const reviews={...doc.reviews};for(const id of checked){const p=pool.find(x=>x.id===id);if(p){const old=reviews[id]||classify(p);reviews[id]={...old,tags:[...new Set([...(old.tags||'').split(',').map(x=>x.trim()).filter(Boolean),tag.trim()])].join(', ')}}}change({...doc,reviews});setTag('');setChecked([])}}>הוספה ל־{checked.length} מוצרים</button></div></section>}
      {!p ? (
        <div className="db-empty">
          <h3>{!pool.length?'נתחיל במוצר הראשון':status==='pending'&&!pool.some(x=>x.status==='pending')?'סיימת לעבור על התור':'אין מוצרים בתצוגה הזו'}</h3>
          <p>{!pool.length?'אפשר להדביק קישור לחנות או לייבא קטלוג ספקים.':'אפשר להוסיף מוצרים או לעבור לרשימה אחרת.'}</p>
          {!panel&&<button className="dark" onClick={()=>setPanel('links')}><Plus size={17}/>הוספת מוצרים</button>}
        </div>
      ) : library && (!id || bulk) ? (
        <div className="db-grid">
          {matches.map((x) => (
            <button key={x.id} aria-pressed={bulk?checked.includes(x.id):undefined} onClick={() => bulk?setChecked(old=>old.includes(x.id)?old.filter(y=>y!==x.id):[...old,x.id]):select(x.id)}>
              <StudioPhoto src={x.image} alt="" />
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
          <button className="db-photo st-photo-open" onClick={()=>{showPhoto(p.image||'');imageDialog.current?.showModal()}} aria-label="הגדלת תמונת המוצר"><StudioPhoto src={p.image} alt={p.title}/></button>
          <dialog ref={imageDialog} className="st-image-dialog"><button onClick={()=>imageDialog.current?.close()}>סגירה</button><StudioPhoto src={photo||p.image} alt={p.title}/></dialog>
          <div className="st-gallery-inline">{[...new Set([p.image,p.facts?.variantImage,...(p.facts?.supplierImages||'').split('\n')].filter(Boolean))].map(g=><button key={g} onClick={()=>{showPhoto(g!);imageDialog.current?.showModal()}}><StudioPhoto src={g} alt="תמונת ספק"/></button>)}</div>
          <div className="db-info">
          <div className="db-row db-title">
            <h3 dir="auto">{p.title}</h3>
            <span dir="auto">{p.price || 'מחיר חסר'}</span>
          </div>
          <p className="db-meta">
            {p.category} · {p.supplier || 'ספק חסר'} · {p.size || p.facts?.variantSize || 'מידות לא אומתו'}
          </p>
          {p.facts?.sugBy && (
            <p className="db-meta" data-suggested>
              {p.facts.sugWhy || 'מועמד לבדיקה'}{p.facts.qualityScore?' · ציון התאמה '+p.facts.qualityScore+'/10':''}
              <span className="st-tags">{[p.ageTags && 'גיל ' + p.ageTags, p.styleTags && p.styleTags.split(', ').map((x) => STYLE_HE[x] || x).join(', '), p.colorTags, p.materialTags, p.themeTags].filter(Boolean).map((t) => <i key={t}>{t}</i>)}</span>
            </p>
          )}
          {p.facts?.skuId&&<p className="db-meta">דגם נבחר: {[p.facts.variantName,p.facts.variantSize].filter(Boolean).join(' · ')} · {p.facts.affiliateLink?(p.facts.linkKeepsVariant==='yes'?'קישור Affiliate לדגם (נבדק)':'קישור Affiliate לדגם'):'ללא קישור Affiliate'}</p>}
          {requiresVerification(p)&&<p role="status">דורש אימות ספק: {supplierVerificationMissing(p).join(', ')||p.facts?.curationIssues||'בדיקה חזותית ומפרט'}. אפשר לשמור אהבתי עיצובית בלבד.</p>}
          <div className="st-review-swipe" aria-label="אזור החלקה להחלטה בלבד" onPointerDown={e=>{swipe.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerCancel={()=>{swipe.current=null}} onPointerUp={e=>{const d=swipe.current;swipe.current=null;if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y;if(Math.abs(x)>96&&Math.abs(x)>2*Math.abs(y)){if(x>0)approve();else edit({status:'rejected'})}}}>החליקי כאן בלבד להחלטה</div>
          <div className="db-row actions st-review-actions">
            <button className="dark" data-approve disabled={approval?.phase === 'saving'} onClick={approve}>
              <Check size={18} />
              {p.status === 'approved' ? 'מאושר בספרייה' : approval?.id === p.id && approval.phase === 'saving' ? 'שומר…' : 'אוהבת'}
            </button>
            <button onClick={() => edit({ status: 'maybe' })}>
              <Heart size={16} />
              אולי
            </button>
            <button onClick={() => edit({ status: 'rejected' })}>
              <X size={18} />
              לא אוהבת
            </button>
          </div>
          {doc.boards.length>0&&<label className="st-scope">אהבתי, לא לקולקציה זו <select value="" onChange={e=>{if(e.target.value)edit({status:'approved',excludedCollections:[...new Set([...(p.excludedCollections||[]),e.target.value])]})}}><option value="">בחירת קולקציה</option>{doc.boards.filter(b=>!p.excludedCollections?.includes(b.id)).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
          <div className="st-inline-tags">
            {([['ageTags','גילאים',['0-2','3-5','6-10','11-17']],['styleTags','סגנון',Object.keys(STYLE_HE)],['aestheticsTags','אופי',['Whimsical','Artistic','Playful','Eclectic']],['themeTags','נושאים',[]],['colorTags','צבעים',[]],['materialTags','חומרים',[]]] as const).map(([k,label,opts])=><div key={k}><small>{label}</small><div>{[...new Set([...opts,...(p[k]||'').split(',').map(x=>x.trim()).filter(Boolean)])].map(t=><button key={t} aria-pressed={(p[k]||'').split(',').map(x=>x.trim()).includes(t)} onClick={()=>{const old=(p[k]||'').split(',').map(x=>x.trim()).filter(Boolean);edit({[k]:old.includes(t)?old.filter(x=>x!==t).join(', '):[...old,t].join(', ')})}}>{k==='styleTags'?STYLE_HE[t]||t:t}</button>)}<input aria-label={'הוספת '+label} placeholder="+" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const v=e.currentTarget.value.trim();if(v){edit({[k]:[...new Set([...(p[k]||'').split(',').map(x=>x.trim()).filter(Boolean),v])].join(', ')});e.currentTarget.value=''}}}}/></div></div>)}
          </div>
          {approval?.id === p.id && (
            <p className="db-approval" aria-live="polite" data-approval={approval.phase}>
              {approval.phase === 'saving' && 'שומר בספרייה…'}
              {approval.phase === 'saved' && (
                <>
                  אושר ונשמר בספרייה · מזהה {p.id.slice(0, 8)}
                  {approval.links ? ` · ${approval.links} שיוכים לחבילות` : ''}
                  {approval.missing.length ? ` · מאושר עיצובית, חסר: ${approval.missing.join(', ')}` : ''}
                  . האישור אינו מפרסם ללקוחות.
                </>
              )}
              {approval.phase === 'failed' && (
                <>
                  השמירה נכשלה, האישור לא נשמר.{' '}
                  <button type="button" onClick={() => { startSaving(approval); retrySave?.() }}>ניסיון חוזר</button>
                </>
              )}
            </p>
          )}
          <div className="db-facts-summary">
            <span>{p.width ? p.width+' ס״מ רוחב':p.size||p.facts?.variantSize||'מידות לא אומתו'}</span>
            <span>{p.rating?'דירוג '+p.rating:'דירוג חסר'}</span>
            <span>{p.facts?.purchases?'רכישות '+p.facts.purchases:'רכישות לא אומתו'}</span>
            <span>{p.facts?.availability==='out'?'אזל מהמלאי':p.facts?.availability==='in'?'במלאי בבדיקה':'מלאי לא אומת'}</span>
          </div>
          {isLighting(p) && (
            <p className="db-meta" data-lighting={lightingMissing(p).length ? 'check' : 'ok'}>
              {lightingMissing(p).length ? 'תאורה · לבדיקה. חסר מהמפרט של המוצר: ' + lightingMissing(p).join(', ') + '. עד שהמפרט ייבדק, החבילה לא תעבור לפרסום.' : 'תאורה · המפרט נבדק ומתאים לישראל.'}
              {warmLightNote(p) && ' ' + warmLightNote(p) + '.'}
            </p>
          )}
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
              <div className="db-row vp-card-actions">
                <button disabled={busy} onClick={()=>{setPanel('pick');window.scrollTo(0,0)}}>בחירת דגם ועיבוד תמונה</button>
                <button disabled={busy||!(p.facts?.originalImage||p.image)} onClick={async()=>{setBusy(true);try{const r=await apiFetch<{original:string;processed:string;method:string}>('/api/admin/products/process-image',{body:{url:p.facts?.originalImage||p.image,label:[p.title,p.facts?.variantName].filter(Boolean).join(' · ')}});await patch(p.id,{image:r.processed,facts:{originalImage:r.original,processedImage:r.processed,imageMethod:r.method,imageState:'done',imageError:''}});notify('התמונה עובדה מחדש')}catch(e){notify(String(e))}finally{setBusy(false)}}}>עיבוד מחדש</button>
                {p.facts?.originalImage&&<a href={p.facts.originalImage} target="_blank" rel="noreferrer">צפייה בתמונת המקור ↗</a>}
              </div>
              {!!p.facts?.supplierImages&&<div className="vp-gallery" aria-label="תמונות הספק">{p.facts.supplierImages.split('\n').filter(Boolean).map(g=><button key={g} disabled={busy} title="בחירה ועיבוד" onClick={async()=>{setBusy(true);try{const r=await apiFetch<{original:string;processed:string;method:string}>('/api/admin/products/process-image',{body:{url:g,label:p.title}});await patch(p.id,{image:r.processed,facts:{originalImage:r.original,processedImage:r.processed,imageMethod:r.method,imageState:'done'}});notify('נבחרה ועובדה תמונה אחרת')}catch(e){notify(String(e))}finally{setBusy(false)}}}><img src={g} alt="" loading="lazy"/></button>)}</div>}
              {p.facts?.imageState==='failed'&&<p className="db-meta">העיבוד האוטומטי לא הצליח{p.facts.imageError?': '+p.facts.imageError:''}. אפשר לבחור תמונה אחרת או להעלות.</p>}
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
                  ['ageTags','גילאים'],['genderTags','מגדרים'],['themeTags','נושאים'],['materialTags','חומרים'],['colorTags','צבעים'],['styleTags','סגנונות'],['locationTags','מיקום בחדר'],['extraCategories','קטגוריות נוספות, מופרדות בפסיקים'],
                ] as const
              ).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input value={p[k]||''} onChange={(e) => edit({ [k]: e.target.value })} />
                </label>
              ))}
              {factFields.filter(([k])=>firstFacts.includes(k)).map(factInput)}
            </div>
            <details className="db-more-facts" key={'more'+p.id}><summary>שדות נוספים, לא חיוניים ל{p.category}</summary><div className="db-fields">{factFields.filter(([k])=>!firstFacts.includes(k)).map(factInput)}</div></details>
            <div className="db-row"><button onClick={()=>findAlternative('similar')}>חיפוש מוצרים דומים</button><button onClick={()=>findAlternative('cheaper')}>זול יותר כולל משלוח</button><button onClick={()=>findAlternative('color')}>צבע נוסף</button><button onClick={()=>findAlternative('supplier')}>ספק חלופי</button></div>
            <button disabled={busy||!p.url} onClick={async()=>{setBusy(true);try{const [r]=await inspectLinks([p.url]);if(r){await patch(p.id,{...(r.image?{image:r.image}:{}),...(r.price?{price:[r.price,r.currency].join(' ')}:{}),facts:Object.fromEntries(Object.entries(r.facts||{}).filter(([,v])=>v))});notify(r.problem||'פרטי המקור נבדקו');}}catch(e){notify(String(e))}finally{setBusy(false)}}}>בדיקת נתוני ספק מחדש</button>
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
