import { buildCatalogVariantId } from '../utils/packageVariants'
import { buildPlacementPlan } from '../utils/placement'
import { PlacementDiagram } from '../components/PlacementDiagram'
import { FilePicker } from './FilePicker'
import { useState, useEffect } from 'react'
import { paintArea, WALL_LAYOUTS } from '../utils/paint'
import { boardFingerprint, generationInputIssues, generationJob, type GenerationKind, type QueueStatus, type QueueJob } from './generationQueue'
import { prepareStudioRoomPhoto } from './roomPhoto'
import { Link } from 'react-router-dom'
import { useData } from '../contexts/DataContext'
import { apiFetch } from '../utils/backend'
import { emptyThemeProducts, newItemId } from '../data/themeProducts'
import { emptyThemeMedia } from '../data/themeMedia'
import { themeCatalogKey } from '../data/themeColorScales'
import { boardPalette, PALETTE_SIZE, renderBlockers } from './moodboard'
import { snapshotMoodboard } from './moodArt'
import { lightingLine } from './lighting'
import { alternatives, limits, categories, amounts, nameApproved, publicationIssues, wallDetails, wallModes, type Asset, type MoodImage, type Product, type Board } from './model'

/** Packs from the manufacturer's coverage per pack, for the one wall whose size is known. Partial or
 * perimeter paint needs the real measured area, so no amount is guessed for them. */
export function packsNeeded(b: Board, p: Product) {
  if (b.wallLayout) {
    if (b.wallLayout !== 'PD-W04' && b.wallLayout !== 'PD-W05') return null
    const H = (b.roomHeight || 240) / 100, L = b.roomWidth / 100
    return Math.ceil(paintArea(b.wallLayout, { H, L, W: L, P: 4 * L }) / Number(p.facts?.coverage))
  }
  if (b.wallMode && b.wallMode !== 'single') return null
  return Math.ceil((b.roomWidth * (b.roomHeight || 240)) / 10000 / Number(p.facts?.coverage))
}

/** The height the studio set for this room. It never replaces the manufacturer's installation and safety instructions. */
export function mountLine(b: Board, p: Product) {
  const cm = b.pieces.find((x) => x.id === p.id)?.mountCm
  return cm ? 'גובה התקנה מומלץ לחדר הזה: ' + cm + ' ס״מ מהרצפה. ההתקנה לפי הוראות היצרן והבטיחות של המוצר' : ''
}

export function Options({ b, pool, update }: Props) {
  return (
    <>
      <div className="db-row db-suggest">
        <h3 dir="ltr">Mix &amp; Match</h3>
        <button className="dark" onClick={() => update({ options: alternatives(b, pool) })}>
          הצעת חלופות מהספרייה
        </button>
      </div>
      {limits.map((limit, i) => {
        if (i === 3 && b.shades?.length)
          return (
            <section key={i} className="db-block">
              <h3>{categories[i]} · <bdi dir="ltr">{b.shades.length} / {limit}</bdi></h3>
              <div className="db-chips">{b.shades.map((s) => <span key={s.hex}><i style={{ background: s.hex }} />{s.name || s.code || s.hex}</span>)}</div>
              <p>הגוונים נבחרים בהמשך העמוד, ב״הקיר המרכזי וטיפולי קיר״.</p>
            </section>
          )
        const group = pool.filter((p) => p.category === categories[i] && p.status === 'approved' && p.facts?.availability!=='out')
        const primary = group.find((p) => b.pieces.some((x) => x.id === p.id))
        const selected = b.options.filter((x) => group.some((p) => p.id === x.id))
        const free = group.filter((p) => !b.pieces.some((x) => x.id === p.id) && !selected.some((x) => x.id === p.id) && (!+p.width||+p.width<=b.roomWidth))
        return (
          <section key={i} className="db-block">
            <h3>
              {categories[i]} · <bdi dir="ltr">{primary ? selected.length + 1 : 0} / {limit}</bdi>
            </h3>
            {!primary ? (
              <p>יש להוסיף מוצר ראשי למודבורד</p>
            ) : (
              <div className="db-grid">
                <div>
                  {primary.image && <img src={primary.image} alt="" />}
                  {primary.title}
                  <small>בחירת המעצב</small>
                  {i===2&&<small>כמות תמונות ראשית: {b.pieces.find(x=>x.id===primary.id)?.qty}. לשינוי עברו ללוח.</small>}
                </div>
                {selected.map((x) => {
                  const p = group.find((y) => x.id === y.id)!
                  return (
                    <div key={p.id}>
                      {p.image && <img src={p.image} alt="" />}
                      {p.title}
                      {i===2&&<label>כמות בקומפוזיציה<select value={x.quantity||2} onChange={e=>update({options:b.options.map(o=>o.id===x.id?{...o,quantity:+e.target.value,approved:false}:o)})}>{[2,3,6].map(n=><option key={n}>{n}</option>)}</select></label>}
                      <div className="db-row">
                        <button
                          aria-pressed={x.approved}
                          onClick={() =>
                            update({ options: b.options.map((o) => (o === x ? { ...o, approved: !o.approved } : o)) })
                          }
                        >
                          {x.approved ? 'אושר ✓' : 'אישור'}
                        </button>
                        <button
                          onClick={() =>
                            update({
                              options: b.options.flatMap((o) =>
                                o !== x ? [o] : free.length ? [{ id: free[0].id, approved: false, quantity:o.quantity }] : [],
                              ),
                            })
                          }
                        >
                          {free.length ? 'החלפה' : 'הסרה'}
                        </button>
                      </div>
                    </div>
                  )
                })}
                {selected.length < limit - 1 && !free.length && <p>אין בספרייה עוד מוצר מאושר בקטגוריה. חסרות {limit - 1 - selected.length} חלופות.</p>}
                {selected.length < limit - 1 && free.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => update({ options: [...b.options, { id: e.target.value, approved: false }] })}
                  >
                    <option value="" disabled>
                      בחירת חלופה
                    </option>
                    {free.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </section>
        )
      })}
    </>
  )
}

type Props = { b: Board; pool: Product[]; update: (v: Partial<Board>) => void }
export function Production({
  b,
  pool,
  update,
  busy,
  run,
  ready,
}: Props & { busy: boolean; run: (f: () => Promise<void>) => void; ready: boolean }) {
  const { uploadImage, colorScales, saveThemeProducts, saveThemeMedia, customThemes, saveCustomThemes } = useData()
  const [prompt, instruct] = useState('')
  const [kind, choose] = useState<GenerationKind>('render')
  const [queue,setQueue] = useState<QueueStatus|null>(null)
  const [queueError,setQueueError] = useState('')
  const [queueOpen,setQueueOpen] = useState(false)
  const [renderError,setRenderError] = useState('')
  const renderAction = (action: () => Promise<void>) => run(async () => {
    setRenderError('')
    try { await action() }
    catch (e) { setRenderError(e instanceof Error ? e.message : String(e)) }
  })
  const refreshQueue=async()=>{try{const result=await apiFetch<QueueStatus>('/api/admin/studio/queue');setQueue(result);setQueueError('')}catch(e){setQueueError(String(e))}}
  useEffect(()=>{if(!queueOpen)return;void refreshQueue();const timer=setInterval(refreshQueue,12000);return()=>clearInterval(timer)},[queueOpen])
  const [angle,setAngle]=useState(1)
  const scale = colorScales.find((s) => s.id === b.scale)
  const picked = b.pieces.flatMap((x) => {
    const p = pool.find((y) => y.id === x.id)
    return p ? [{ ...p, quantity: x.qty, locked: x.locked, optional: !!x.optional }] : []
  })
  const hero = b.assets.find((a) => a.kind === 'render' && a.approved)?.url
  const teaserAsset = b.assets.find((a) => a.kind === 'teaser' && a.approved)
  const teaser = teaserAsset?.url
  const approved =
    picked.length === b.pieces.length &&
    picked.length > 0 &&
    picked.every((p) => p.status === 'approved' && /^https?:\/\//.test(p.url))
  const approvedAngles = new Set(b.assets.filter(a=>a.kind==='angle'&&a.approved).map((a,i)=>a.angle||i+1)).size
  const missing = [
    !approved && 'מוצרים מאושרים עם קישורים',
    picked.some(p=>!p.image) && 'תמונות מקור לכל מוצר',
    picked.some(p=>amounts(p)===null) && 'מחירים מאומתים',
    picked.some(p=>!(p.size||p.width||p.facts?.dimensions)) && 'מידות מאומתות',
    picked.some(p=>!p.guide.trim()) && 'הוראות יישום מאומתות',
    picked.some(p=>p.facts?.availability==='out') && 'מוצרים שאזלו מהמלאי',
    !hero && 'הדמיה מאושרת',
    approvedAngles < 3 && 'שלוש זוויות מאושרות',
    !teaser && 'טיזר מאושר',
    !b.name.trim() && 'שם חדר',
    !nameApproved(b) && 'שם קולקציה מאושר בעברית ובאנגלית',
    !b.concept.trim() && 'תיאור העיצוב',
    ...publicationIssues(b,pool)
  ].filter(Boolean)
  const valid = !missing.length && !!scale && !b.draft
  const costs= picked.reduce<Record<string,number>>((acc,p)=>{const value=amounts(p);const currency=p.facts?.currency||(/₪|ILS/.test(p.price)?'ILS':/USD|\$/.test(p.price)?'USD':/EUR|€/.test(p.price)?'EUR':'');if(value!==null&&currency)acc[currency]=(acc[currency]||0)+value*p.quantity;return acc},{})
  
  const source = (kind === 'render' ? b.base : hero)||''
  const asset = (url: string, extra: Partial<Asset> = {}): Asset => ({ kind: kind === 'fix' ? 'render' : kind, url, approved: false, at: new Date().toISOString(), ...(kind==='angle'?{angle}:{}), ...(kind==='fix'?{fix:true}:{}), ...extra })
  const append = (url: string, extra: Partial<Asset> = {}, board: Partial<Board> = {}) => update({ assets: [asset(url, extra), ...b.assets], ...board })
  // A main render is paid for only on approved decisions, and the moodboard JPEG is drawn at that very moment.
  const keepSiteMark = (image: MoodImage): MoodImage => ({ ...image, ...(b.moodImage?.forSite && b.moodImage.key === image.key ? { forSite: true } : {}) })
  const blockers = kind === 'render' ? renderBlockers(b) : []
  const inputIssues = generationInputIssues(b,pool,source,!!scale,kind==='render')
  const canGenerate = !busy && ready && !blockers.length && !inputIssues.length
  const snapshot = async () => (kind === 'render' ? (await snapshotMoodboard(b, picked, (f) => uploadImage(f, 'package-gallery'))).image : undefined)
  async function generate() {
    if ((!source&&kind!=='render') || (kind!=='teaser' && !window.confirm('לשלוח בקשה למנוע ההדמיה? הפעולה עשויה לחייב את חשבון הסטודיו.'))) return
    const mood=await snapshot()
    const job=await generationJob(b,pool,scale,kind,source,prompt,angle,mood)
    const started=performance.now()
    const result=await apiFetch<{url:string;model?:string}>('/api/admin/ai/generate',{body:job.input})
    append(result.url,{engine:result.model,seconds:Math.round((performance.now()-started)/1000),...(mood?{moodboard:mood.url}:{})},mood?{moodImage:keepSiteMark(mood)}:{})
  }
  const [engines,setEngines]=useState<{engines:string[];costPerImage:number}|null>(null)
  const [compareWith,setCompareWith]=useState<string[]>([])
  /** The same request on several engines, side by side: the engine is chosen by results, not by a fixed supplier. */
  async function compareEngines() {
    if ((!source&&kind!=='render') || compareWith.length < 2) return
    const cost = (engines?.costPerImage || 0) * compareWith.length
    if (!window.confirm('להריץ את אותה בקשה על '+compareWith.length+' מנועים? אומדן $'+cost.toFixed(2)+' USD.')) return
    const mood=await snapshot()
    const job=await generationJob(b,pool,scale,kind,source,prompt,angle,mood)
    const made: Asset[] = [], failed: string[] = []
    for (const engine of compareWith) {
      const started=performance.now()
      try {
        const result=await apiFetch<{url:string;model?:string}>('/api/admin/ai/generate',{body:{...job.input,engine}})
        made.push(asset(result.url,{engine:result.model||engine,seconds:Math.round((performance.now()-started)/1000),...(mood?{moodboard:mood.url}:{})}))
      } catch (e) { failed.push(engine+': '+String(e)) }
    }
    if (made.length) update({ assets: [...made, ...b.assets], ...(mood?{moodImage:keepSiteMark(mood)}:{}) })
    if (failed.length) throw new Error('חלק מהמנועים נכשלו · '+failed.join(' · '))
  }
  const aiAssets = b.assets.filter(a => a.kind !== 'teaser' && !a.uploaded)
  const engineStats = Object.entries(aiAssets.reduce<Record<string,{n:number;seconds:number;approved:number}>>((acc,a)=>{const k=a.engine||'לא נרשם';acc[k]=acc[k]||{n:0,seconds:0,approved:0};acc[k].n++;acc[k].seconds+=a.seconds||0;if(a.approved)acc[k].approved++;return acc},{}))
  const started = b.createdAt || b.assets.map(a=>a.at).sort()[0]
  const hours = started ? ((new Date(b.draftAt || Date.now()).getTime() - new Date(started).getTime()) / 36e5) : null
  async function enqueue() {
    if(!source&&kind!=='render')return
    const status=await apiFetch<QueueStatus>('/api/admin/studio/queue')
    const cost=kind==='teaser'?0:status.estimatedUsd
    if(!confirm('להוסיף משימה אחת לרקע? אומדן עלות: $'+cost.toFixed(2)+' USD. לא תתבצע הרצה חוזרת ללא אישור.'))return
    const mood=await snapshot()
    const job=await generationJob(b,pool,scale,kind,source,prompt,angle,mood)
    await apiFetch('/api/admin/studio/queue',{body:{jobs:[job],confirmed:true,maxEstimatedUsd:cost}})
    if(mood)update({moodImage:keepSiteMark(mood)})
    setQueueOpen(true);await refreshQueue()
  }
  async function attach(job:QueueJob){
    const origin=(job.kind==='render'?b.base:hero)||''
    if((!origin&&job.kind!=='render')||!job.url||boardFingerprint(b,pool,origin)!==job.fingerprint)throw new Error('הלוח השתנה מאז ההרצה. יש ליצור תוצר חדש.')
    if(b.assets.some(a=>a.url===job.url))return
    update({assets:[{kind:job.kind==='touchup'?'render':job.kind,url:job.url,approved:false,at:new Date().toISOString(),...(job.angle?{angle:job.angle}:{}),...(job.kind==='touchup'?{fix:true}:{}),...(job.input.refs?.moodboard?.url?{moodboard:job.input.refs.moodboard.url}:{}),...(job.input.engine?{engine:job.input.engine}:{})},...b.assets]})
  }
  const row = (p: Product) => ({
    name: p.title,
    link: p.url,
    image: p.image,
    price: p.price,
    supplier: p.supplier,
    dimensions: p.size || p.facts?.dimensions || [p.width&&'רוחב '+p.width,p.facts?.height&&'גובה '+p.facts.height,p.facts?.depth&&(['שטיח','מיטה'].includes(p.category)?'אורך ':'עומק ')+p.facts.depth].filter(Boolean).join(' · '),
    notes: [lightingLine(p), mountLine(b, p), b.pieces.find((x) => x.id === p.id)?.optional ? 'אקססוריז אופציונלי' : '', p.facts?.skuId ? '' : p.variant, p.facts?.code, p.note, p.guide, p.shipping].filter(Boolean).join(' · '),
    // The exact model (variant picker): SKU link, the instruction in the shopping list, both photos and the affiliate link.
    ...(p.facts?.skuId || p.facts?.variantName
      ? { variant: { name: p.facts.variantName || p.variant || '', skuId: p.facts.skuId || '', color: p.facts.variantColor || '', size: p.facts.variantSize || '', image: p.facts.variantImage || p.facts.originalImage || '', linkKeepsVariant: p.facts.linkKeepsVariant === 'yes' } }
      : {}),
    ...(p.facts?.processedImage && p.facts.originalImage && p.facts.processedImage === p.image ? { originals: { [p.image]: p.facts.originalImage } } : {}),
    ...(p.facts?.affiliateLink ? { affiliateLink: p.facts.affiliateLink, affiliateFor: p.url, affiliateStatus: 'converted' } : {}),
  })
  async function draft() {
    if (!valid || !hero || !teaser || !window.confirm('ליצור חבילה חדשה ומוסתרת לבדיקה במערכת הניהול?')) return
    await apiFetch('/api/admin/studio/validate-lighting',{body:{products:pool.filter(p=>p.category==='מנורה'&&(picked.some(x=>x.id===p.id)||b.options.some(o=>o.id===p.id&&o.approved)))}})
    const id = 'studio'+b.id.replace(/-/g,'').slice(0,30),
      key = themeCatalogKey(b.gender, b.age, id)
    if(customThemes.some(t=>t.id===id && !t.hidden)) throw new Error('הלוח כבר פורסם באתר. יש ליצור לוח חדש לשינויים.')
    const products = emptyThemeProducts(),
      media = emptyThemeMedia()
    const seen = new Set<string>()
    for (const p of picked) {
      const variants = seen.has(p.category)
        ? []
        : pool
            .filter(
              (x) =>
                x.category === p.category &&
                x.status === 'approved' &&
                b.options.some((o) => o.id === x.id && o.approved) &&
                !picked.some((y) => y.id === x.id),
            )
            .map(x=>({...row(x),quantity:b.options.find(o=>o.id===x.id)?.quantity||p.quantity}))
      seen.add(p.category)
      products.master[p.section].push({ ...row(p), quantity: p.quantity, id: newItemId(), alternatives: variants })
    }
    media.renders[b.scale + ':paint'] = {
      hero,
      gallery: b.assets
        .filter((a) => a.kind === 'angle' && a.approved)
        .map((a) => a.url)
        .slice(0, 3),
    }
    media.teasers[b.scale] = teaser
    media.roomDetails = { [b.scale + ':paint']: { placement: buildPlacementPlan(b, pool), concept:b.concept, ...(boardPalette(b).length===PALETTE_SIZE?{palette:boardPalette(b).map(c=>c.hex),paletteNames:boardPalette(b).map(c=>c.name)}:{}), ...wallDetails(b), midragUrl:'https://www.midrag.co.il/' } }
    media.builder = structuredClone({ at: new Date().toISOString(), board: b.name, plainTeasers: teaserAsset?.uploaded ? [] : [teaser], teasers: media.teasers, renders: media.renders, roomDetails: media.roomDetails })
    await saveThemeProducts(b.gender, b.age, id, products, b.name)
    await saveThemeMedia(b.gender, b.age, id, media, b.name)
    const settings = await apiFetch<{ themeColorScales?: Record<string, string[]> }>('/api/admin/settings')
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: { themeColorScales: { ...settings.themeColorScales, [key]: [b.scale] } },
    })
    await saveCustomThemes([
      ...customThemes.filter(t=>t.id!==id),
      { id, gender: b.gender, ageId: b.age, name: b.name.trim(), nameEn: b.nameEn!.trim(), concept: b.concept, hidden: true },
    ])
    update({ draft: key, draftAt: new Date().toISOString() })
  }
  return (
    <>
      <section className="st-card db-production" id="db-render" aria-label="הדמיות הקולקציה">
      <h3>הדמיות הקולקציה</h3>
      {!!blockers.length&&<p data-moodboard="open">לפני הפקת הדמיה ראשית חסר: {blockers.join(', ')}. כך לא משלמים על הדמיה שתשתנה.</p>}
      {kind==='render'&&!blockers.length&&<p data-moodboard="ready">המודבורד, הקיר והגוון אושרו. תמונת המודבורד העדכנית תצורף אוטומטית לבקשת ההדמיה.</p>}
      {!!inputIssues.length && <p data-render-missing>להפקת התוצר עדיין נדרש: {inputIssues.map(x => x==='תמונת מקור' ? (kind==='render'?'תמונת החדר המקורית':'הדמיה ראשית מאושרת') : x).join(' · ')}.</p>}
      {!ready && <p>ממתינים לסנכרון הלוח לפני ההפקה.</p>}
      {renderError && <p role="alert" data-render-error>{renderError}</p>}
      <div className="db-fields">
        <label>
          צילום חדר סטודיו (לא חובה להדמיה ראשית)
          <FilePicker caption="בחירת תמונה"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) renderAction(async () => update({ base: await uploadImage(await prepareStudioRoomPhoto(f)) }))
            }}
          />
        </label>
        <label>
          סוג התוצר
          <select value={kind} onChange={(e) => { choose(e.target.value as GenerationKind);setRenderError('') }}>
            <option value="render">הדמיה ראשית</option>
            <option value="fix">תיקון מקומי</option>
            <option value="angle">זווית נוספת</option>
            <option value="teaser">טיזר ריבועי</option>
          </select>
        </label>
      </div>
      {kind==='angle'&&<label>זווית נדרשת<select value={angle} onChange={e=>setAngle(+e.target.value)}><option value={1}>מבט למיטה</option><option value={2}>מבט לחלון</option><option value={3}>מבט מהפינה הנגדית</option></select></label>}
      {kind==='render'&&!b.base&&<p>הדמיית קונספט מתוך המודבורד והמוצרים האמיתיים, לא חדר לקוח ולא תכנית מידות.</p>}
      {source && <img className="db-source" src={source} alt="מקור" />}
      <textarea
        placeholder="הוראות למנוע ההדמיה, זווית או תיקון נקודתי"
        value={prompt}
        onChange={(e) => instruct(e.target.value)}
      />
      <div className="db-row">
        <button
          className="dark"
          disabled={!canGenerate}
          onClick={() => renderAction(generate)}
        >
          {kind==='teaser'?'יצירת טיזר מפריטים מאושרים (ללא AI)':'יצירה באמצעות AI'}
        </button>
        <label>
          או העלאת תוצר מוכן
          <FilePicker caption="בחירת תמונה"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) run(async () => append(await uploadImage(f), { uploaded: true }))
            }}
          />
        </label>
      </div>
      <details className="db-block" data-engine-compare onToggle={(e)=>{if((e.target as HTMLDetailsElement).open&&!engines)run(async()=>setEngines(await apiFetch('/api/admin/studio/engines')))}}>
        <summary>מבחן מנועים — אותה בקשה על כמה מנועים</summary>
        <p>בוחרים 2–3 מנועים, משווים דיוק מוצרים, עקביות ואיכות סטייל, ומאשרים את התוצר הטוב. הזמן והמנוע נשמרים בדוח הפיילוט.</p>
        {engines?.engines.map(e=><label key={e} className="db-check"><input type="checkbox" checked={compareWith.includes(e)} onChange={ev=>setCompareWith(old=>ev.target.checked?[...old,e].slice(0,3):old.filter(x=>x!==e))}/><bdi dir="ltr">{e}</bdi></label>)}
        {engines&&!engines.engines.length&&<p>אין מנועי תמונה זמינים למפתח בשרת.</p>}
        <button disabled={!canGenerate||kind==='teaser'||compareWith.length<2} onClick={()=>renderAction(compareEngines)}>הרצת ההשוואה</button>
      </details>
      <div className="db-row"><button disabled={!canGenerate} onClick={()=>renderAction(enqueue)}>הוספה לתור הפקה ברקע</button><button onClick={()=>setQueueOpen(!queueOpen)} aria-expanded={queueOpen}>תור הפקות שמור</button></div>
      {queueOpen&&<section className="db-block db-panel"><h3>תור הפקות</h3><p>משימות מאושרות נשמרות בשרת ומבוצעות גם כשהאפליקציה סגורה. הרצה יומית, או הרצה מיידית ידנית של המשימה הבאה. התוצרים ממתינים לאישור.</p>
      {queueError&&<p role="alert">{queueError}</p>}
      <div className="db-row"><button onClick={()=>void refreshQueue()}>רענון</button><button disabled={busy||!queue?.jobs.some(j=>j.status==='queued')} onClick={()=>run(async()=>{await apiFetch('/api/admin/studio/queue/run',{body:{}});await refreshQueue()})}>הרצת המשימה הבאה כעת</button></div>
      {queue?.jobs.slice().reverse().map(j=><div key={j.id} className="db-block"><strong>{j.input.themeName} · {({render:'הדמיה',angle:'זווית',teaser:'טיזר',touchup:'תיקון'})[j.kind]} {j.angle||''}</strong><p>{({queued:'ממתינה',running:'בהרצה',done:'מוכנה לבדיקה',failed:'נכשלה',cancelled:'בוטלה'})[j.status]} · אומדן ${j.estimatedUsd.toFixed(2)}</p>{j.error&&<p>{j.error}</p>}{j.status==='queued'&&<button onClick={()=>run(async()=>{await apiFetch('/api/admin/studio/queue/'+j.id+'/cancel',{body:{}});await refreshQueue()})}>ביטול משימה</button>}{j.status==='done'&&j.url&&j.boardId===b.id&&<div className="db-row"><a href={j.url} target="_blank" rel="noreferrer">צפייה בתוצר</a><button disabled={b.assets.some(a=>a.url===j.url)} onClick={()=>run(()=>attach(j))}>הוספה ללוח לבדיקה</button></div>}</div>)}
      {!queue?.jobs.length&&<p>אין משימות בתור.</p>}</section>}
      <p>
        ליצירת הדמיה כל המוצרים צריכים להיות מאושרים, עם תמונה וקישור. עד 12 מוצרים נשלחים גם כתמונות נפרדות (פריטי החובה קודם), והשאר מופיעים במודבורד וברשימה. לתיקון, זוויות וטיזר נדרשת הדמיה מאושרת. הטיזר מורכב מתצלומי המוצרים ותקריבים בלבד.
      </p>
      <div className="db-grid" data-assets>
        {b.assets.map((a) => (
          <div key={a.at}>
            <a href={a.url} target="_blank" rel="noreferrer">
              <img src={a.url} alt="תצוגת התוצר" />
            </a>
            <small>{a.kind === 'render' ? (a.fix?'תיקון':'הדמיה') : a.kind === 'angle' ? 'זווית '+(a.angle||'נוספת') : 'טיזר'}{a.engine?' · '+a.engine:''}{a.seconds?' · '+a.seconds+' שנ׳':''}</small>
            <button
              aria-pressed={a.approved}
              onClick={() =>
                update({
                  assets: b.assets.map((x) =>
                    x === a
                      ? { ...x, approved: !x.approved }
                      : (a.kind==='render'&&x.kind!=='render') || (x.kind === a.kind && (a.kind !== 'angle'||(x.angle&&x.angle===a.angle)))
                        ? { ...x, approved: false }
                        : x,
                  ),
                })
              }
            >
              {a.approved ? 'אושר ✓' : 'אישור'}
            </button>
          </div>
        ))}
      </div>
      </section>
      <section className="st-card" id="db-publish" aria-label="מעבר לאתר">
      <details className="db-block" data-pilot-report>
        <summary>דוח עבודה לחבילה</summary>
        <p>זמן עבודה: {hours===null?'לא נרשם':hours<1?Math.round(hours*60)+' דקות':hours.toFixed(1)+' שעות'}{b.draftAt?' (עד יצירת הטיוטה)':' (עד עכשיו)'}</p>
        <p>תוצרי AI: {aiAssets.length} · הדמיות {aiAssets.filter(a=>a.kind==='render'&&!a.fix).length} · תיקונים {aiAssets.filter(a=>a.fix).length} · זוויות {aiAssets.filter(a=>a.kind==='angle').length} · אושרו {aiAssets.filter(a=>a.approved).length}</p>
        <p>עלות AI משוערת: {engines?'$'+(aiAssets.length*engines.costPerImage).toFixed(2)+' USD (אומדן, לא חיוב בפועל)':'נפתח במבחן המנועים'}</p>
        <p>עקביות זוויות: {approvedAngles}/3 זוויות מאושרות · דיוק מוצרים: {picked.filter(p=>p.status==='approved'&&p.image&&/^https?:/.test(p.url)).length}/{picked.length} מוצרים עם תמונה וקישור מאומתים</p>
        {engineStats.map(([engine,v])=><p key={engine}><bdi dir="ltr">{engine}</bdi>: {v.n} תוצרים · ממוצע {v.n&&v.seconds?Math.round(v.seconds/v.n)+' שנ׳':'—'} · {v.approved} אושרו</p>)}
        <p>פרסום: {b.draft?'טיוטה נוצרה'+(b.draftAt?' ב־'+new Date(b.draftAt).toLocaleString('he-IL'):''):'טרם נוצרה טיוטה'}</p>
      </details>
      <details className="db-block">
        <summary>רשימת רכישה, מיקום ומדריך ביצוע</summary>
        <PlacementDiagram plan={buildPlacementPlan(b,pool)}/>
        {picked.map((p) => (
          <div className="db-row" key={p.id}>
            <span>
              {p.quantity} × {p.title}{p.optional ? ' (אופציונלי)' : ''} · {p.price || 'מחיר חסר'} {p.variant} {p.size} {p.guide}
            </span>
            {/^https?:\/\//.test(p.url) && (
              <a target="_blank" rel="noreferrer" href={p.url}>
                למוצר
              </a>
            )}
          </div>
        ))}
        {Object.entries(costs).map(([currency,sum])=><p key={currency}>סכום מוצרים ידועים: {sum.toFixed(2)} {currency} (לפני משלוח)</p>)}
        {picked.filter(p=>Number(p.facts?.coverage)>0&&b.roomHeight).map(p=><p key={p.id} data-coverage>{p.title}: {packsNeeded(b,p)===null?(b.wallLayout?WALL_LAYOUTS[b.wallLayout].name:wallModes[b.wallMode||'single'])+' — יש למדוד את השטח הצבוע בפועל ולחלק בכיסוי לאריזה ('+p.facts?.coverage+' מ״ר).':packsNeeded(b,p)+' אריזות לפי כיסוי לאריזה שהוזן ('+p.facts?.coverage+' מ״ר) לקיר אחד.'} יש לאשר מספר שכבות, פתחים והתאמת דוגמה מול הוראות היצרן.</p>)}
        <p>שטח קיר: {b.roomWidth>0&&b.roomHeight?((b.roomWidth*b.roomHeight)/10000).toFixed(2)+' מ״ר':'הזינו רוחב וגובה בלוח'}. לכמות חומר יש להסתמך על כיסוי יצרן מאומת.</p>
        <p>התקנות וחשמל יבוצעו בידי בעל מקצוע מתאים, חשמל בידי בעל רישיון בלבד.</p>
        <button onClick={() => window.print()}>הדפסה / שמירה כ־PDF</button>
      </details>
      <h3>מעבר לאתר</h3>
      {b.draft ? (
        <>
        <Link target="_blank" rel="noopener" to={`/package/${buildCatalogVariantId(b.draft.split(':')[2], b.gender, b.age, b.scale)}?preview=1&wall=paint`}>
          תצוגת הלקוח באתר, עם הנתונים של הטיוטה ←
        </Link>
        <Link target="_blank" rel="noopener" to={'/admin?tab=packages&theme=' + encodeURIComponent(b.draft)}>
          פתיחת הטיוטה לבדיקה ופרסום במערכת הניהול ←
        </Link>
        </>
      ) : (
        <>
          <p>
            {missing.length ? 'חסר לפני העברה לטיוטה: ' + missing.join(' · ') : 'כל בדיקות המוכנות הושלמו.'}
          </p>
          <button disabled={!ready || !valid || busy} className="dark" onClick={() => run(draft)}>
            יצירת טיוטת חבילה חדשה
          </button>
        </>
      )}
      </section>
    </>
  )
}
