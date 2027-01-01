import { FilePicker } from './FilePicker'
import { useState } from 'react'
import { apiFetch } from '../utils/backend'
import { productKey } from '../utils/productKey'
import type { Add } from './Intake'
import type { Product } from './model'
import { localMatches, productText } from './search'
import { readCatalog, readSupplierFeed, emptyRow, type CatalogRow } from './catalog'
import { StudioPhoto } from './StudioPhoto'

type Row = CatalogRow
function data(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('קריאת הקובץ נכשלה'))
    reader.readAsDataURL(file)
  })
}
export function Scout({ pool, add, rank }: { pool: Product[]; add: Add; rank: (ids: string[]) => void }) {
  const [brief, describe] = useState('')
  const [file, choose] = useState<File>()
  const [rows, show] = useState<Row[]>([])
  const [usage,setUsage]=useState<{attempts:number;completed:number;failed:number;estimatedImageUsd:number;unknownEstimate:number;limit:{requests:number;minutes:number;concurrent:number};entries:{id:string;kind:string;startedAt:number;status:string;model?:string;estimatedUsd:number|null}[]} | null>(null)
  const [report,setReport]=useState<{at:string;candidateIds:string[];counts:{category:string;approved:number}[];missingPrices:number;missingImages:number;products:number}>()
  const [background,setBackground]=useState<string|null>(null)
  const [source,setSource]=useState('')
  const [supplier,setSupplier]=useState('')
  const [terms,acceptTerms]=useState(false)
  const [found,setFound]=useState<{id:string;title:string;image:string;url:string;price:string;currency:string;rating:string;purchases:string;shop:string;partial?:string[];partialHe?:string[]}[]>([])
  const [busy, wait] = useState(false)
  const [message, notify] = useState('')
  async function request(catalog: boolean) {
    if(catalog && !terms){notify('יש לאשר שהקטלוג ממקור רשמי ומורשה.');return}
    if(catalog && file && /\.(csv|tsv|xlsx|json)$/i.test(file.name)){
      wait(true);notify('')
      try{const result=await readCatalog(file);show(result.map(r=>({...r,supplier:r.supplier||supplier})));notify('נמצאו '+result.length+' שורות. יש לאמת ולבחור לפני קליטה.')}catch(e){notify(String(e))}finally{wait(false)}
      return
    }
    if (file && file.size > 2700000) {
      notify('יש לבחור קובץ עד 2.7MB')
      return
    }
    if (!confirm('לשלוח את הנתונים למנוע ה־AI של הסטודיו? ייתכן חיוב לפי שימוש.')) return
    wait(true)
    notify('')
    try {
      const available=pool.filter(p=>p.status!=='rejected')
      const local=localMatches(brief,available)
      const candidates=[...new Map([...local,...available].map(p=>[p.id,p])).values()].slice(0,150)
      const result = await apiFetch<{ rows?: Row[]; indices?: number[] }>('/api/admin/studio/scout', {
        body: {
          catalog,
          brief,
          file: file ? await data(file) : undefined,
          products: catalog
            ? []
            : candidates.map(productText),
        },
      })
      if (catalog) {
        show((result.rows ?? []).map(r=>({...emptyRow(),...r,supplier:r.supplier||supplier})))
        notify('נמצאו ' + (result.rows?.length ?? 0) + ' מוצרים. יש לאמת את הנתונים מול המקור לפני שמירה.')
      } else {
        const ids = [...new Set([...local.map(p=>p.id),...(result.indices??[]).map(i=>candidates[i]?.id).filter(Boolean)])]
        rank(ids)
        notify('נמצאו ' + ids.length + ' התאמות. אפשר לעבור בין מצבי האישור.')
      }
    } catch (e) {
      if(!catalog){const fallback=localMatches(brief,pool.filter(p=>p.status!=='rejected'));rank(fallback.map(p=>p.id));notify('מנוע AI לא זמין. נמצאו '+fallback.length+' התאמות בחיפוש המקומי.')}else notify(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <section className="db-block db-panel">
      <h3>חיפוש לפי השראה וייבוא קטלוגים</h3>
      <button disabled={busy} onClick={async()=>{wait(true);try{const r=await apiFetch<{report:NonNullable<typeof report>;lastBackgroundReport:string|null}>('/api/admin/studio/scout-report');setReport(r.report);setBackground(r.lastBackgroundReport)}catch(e){notify(String(e))}finally{wait(false)}}}>דוח פערים והמלצות</button>
      <button disabled={busy} onClick={async()=>{wait(true);try{setUsage(await apiFetch<NonNullable<typeof usage>>('/api/admin/studio/usage'))}catch(e){notify(String(e))}finally{wait(false)}}}>יומן שימוש ב-AI</button>
      {usage&&<section className="db-block"><p>24 שעות: {usage.attempts} בקשות בתשלום אפשרי · {usage.completed} הסתיימו · {usage.failed} נכשלו.</p><p>עלות משוערת לתמונות שנשלחו: ${usage.estimatedImageUsd.toFixed(2)} USD · {usage.unknownEstimate} בקשות ללא אומדן. זה אינו חיוב בפועל.</p><p>מגבלה: {usage.limit.requests} בקשות ל-{usage.limit.minutes} דקות, עד {usage.limit.concurrent} במקביל.</p>{usage.entries.map(e=><p key={e.id}>{new Date(e.startedAt).toLocaleString('he-IL')} · {({catalog:'קטלוג',search:'חיפוש',names:'הצעות שם',render:'הדמיה',angle:'זווית',touchup:'תיקון',teaser:'טיזר'} as Record<string,string>)[e.kind]||e.kind} · {({done:'הושלם',failed:'נכשל',running:'נשלח'} as Record<string,string>)[e.status]||e.status} {e.model||''}</p>)}</section>}
      {report&&<div className="db-block"><p>{report.products} מוצרים · {report.missingPrices} ללא מחיר · {report.missingImages} ללא תמונה</p><p>קטגוריות ללא מוצר מאושר: {report.counts.filter(c=>!c.approved).map(c=>c.category).join(', ')||'אין'}</p><p>סריקת רקע אחרונה: {background?new Date(background).toLocaleString('he-IL'):'טרם בוצעה'}</p><button onClick={()=>rank(report.candidateIds)}>פתיחת תור ההמלצות</button></div>}
      <p>חיפוש בכל הספרייה לפי תיאור, או דירוג חכם של עד 150 מועמדים לפי תמונת השראה. ייבוא מקטלוגים רשמיים: PDF, תמונה, CSV, Excel או JSON מספק מורשה.</p>
      <textarea
        value={brief}
        onChange={(e) => describe(e.target.value)}
        placeholder="לדוגמה, מנורת עץ טבעי לחדר תינוקות"
      />
      <FilePicker caption="בחירת קטלוג או תמונה"
        accept="image/jpeg,image/webp,image/png,application/pdf,.csv,.tsv,.xlsx,.json"
        onChange={(e) => choose(e.target.files?.[0])}
      />
      <div className="db-fields"><label>שם ספק<input value={supplier} onChange={e=>setSupplier(e.target.value)} placeholder="נירלט / Blinds for You / ספק אחר" list="pd-suppliers"/></label><label>קישור מקור רשמי / גרסה<input value={source} onChange={e=>setSource(e.target.value)}/></label></div>
      <datalist id="pd-suppliers"><option value="נירלט"/><option value="Blinds for You"/><option value="AliExpress"/><option value="Pinterest"/></datalist>
      <label className="db-check"><input type="checkbox" checked={terms} onChange={e=>acceptTerms(e.target.checked)}/> הקטלוג ממקור רשמי המותר לשימוש</label>
      <details className="db-block"><summary>חיבור ספק רשמי / תבנית API</summary><p>חיבור ידני לפיד JSON מאושר בלבד, אם הספק תומך ב־CORS. נתוני גישה לא נשמרים; לספק ללא פיד יש להעלות קובץ. החיבור אינו סורק חשבונות או מחלץ נתונים ללא הרשאה.</p><button disabled={!terms||!source.startsWith('https://')||busy} onClick={async()=>{wait(true);notify('');try{const result=await readSupplierFeed(source);show(result.map(r=>({...r,supplier:r.supplier||supplier})));notify('התקבלו '+result.length+' שורות לבדיקת המעצב.')}catch(e){notify('הפיד אינו נגיש מהדפדפן. ניתן לייבא קובץ מורשה. '+String(e))}finally{wait(false)}}}>טעינת פיד JSON מורשה</button><a download="petite-supplier-template.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({version:1,products:[emptyRow()]},null,2))}>הורדת תבנית JSON לספק</a></details>
      <section className="db-block" data-aliexpress-search>
        <h4>איתור מוצרים חדשים ב־AliExpress</h4>
        <p>חיפוש לפי התיאור שלמעלה, רק מוצרים עם משלוח לישראל, לפי מספר רכישות. התוצאות נכנסות לתור הבדיקה רק באישור, עם הנתונים שהספק החזיר בלבד.</p>
        <button disabled={busy||!brief.trim()} onClick={async()=>{wait(true);notify('');try{const r=await apiFetch<{products:typeof found;note?:string;searched?:string}>('/api/admin/studio/aliexpress-search',{body:{keywords:brief}});const fresh=(r.products||[]).filter(x=>!pool.some(p=>productKey(p.url)===productKey(x.url)));setFound(fresh);notify((r.note?r.note+' ':'')+((r.searched?'חיפוש חיצוני ב־AliExpress: "'+r.searched+'". ':'')+'נמצאו '+fresh.length+' מוצרים רלוונטיים חדשים שלא בספרייה'+((r.products||[]).length>fresh.length?' ('+((r.products||[]).length-fresh.length)+' כבר בספרייה)':'')+'.'))}catch(e){notify(String(e))}finally{wait(false)}}}>חיפוש ב־AliExpress</button>
        {!!found.length&&<div className="db-source-head" data-source="external"><span><strong>תוצאות מ־AliExpress</strong> · {found.length} מוצרים שעדיין לא בספרייה. אישור מעביר מוצר אחד לתור הבדיקה.</span><button onClick={()=>setFound([])}>סגירת התוצאות</button></div>}
        {found.map(x=><div className="db-row db-external" key={x.id} data-found-product>
          {x.image&&<StudioPhoto src={x.image} alt=""/>}
          <span dir="auto">{x.title}<small>{[x.price&&x.price+' '+x.currency,x.rating&&'דירוג '+x.rating,x.purchases&&x.purchases+' רכישות'].filter(Boolean).join(' · ')||'נתונים חסרים'}</small>{!!x.partial?.length&&<em className="db-partial" data-partial>התאמה חלקית · חסר: {(x.partialHe?.length?x.partialHe:x.partial).join(', ')}</em>}</span>
          <button disabled={busy} onClick={async()=>{wait(true);try{await add({kind:'product',title:x.title,url:x.url,productKey:productKey(x.url),supplier:'AliExpress',image:x.image,price:[x.price,x.currency].filter(Boolean).join(' '),facts:{productRating:x.rating,purchases:x.purchases,currency:x.currency,shipping:'יש משלוח לישראל (לפי AliExpress)',source:'AliExpress API',checkedAt:new Date().toISOString()},note:x.shop});setFound(old=>old.filter(y=>y!==x))}catch(e){notify(String(e))}finally{wait(false)}}}>הוספה לתור הבדיקה</button>
        </div>)}
      </section>
      <div className="db-row">
        <button disabled={busy||!brief.trim()} onClick={()=>{const found=localMatches(brief,pool.filter(p=>p.status!=='rejected'));rank(found.map(p=>p.id));notify('נמצאו '+found.length+' התאמות בחיפוש מקומי ללא חיוב.')}}>חיפוש מקומי</button>
        <button disabled={busy || (!brief && !file) || (file && !file.type.startsWith('image/'))} onClick={() => request(false)}>
          חיפוש חכם בספרייה
        </button>
        <button disabled={busy || !file || !terms} onClick={() => request(true)}>
          חילוץ קטלוג לבדיקה
        </button>
      </div>
      <p>{busy ? 'בעבודה…' : message}</p>
      {rows.map((r, i) => {
        const duplicate = pool.some(p=>(!!r.url && productKey(p.url)===productKey(r.url))|| (!!r.code&&p.facts?.code===r.code&&p.supplier===r.supplier))
        return (
          <section className="db-block" key={i}>
            <div className="db-fields">
              {(['שם', 'ספק', 'קוד', 'מידות', 'מחיר', 'קישור','קישור תמונה','חומר / בד','שקיפות','מטבע'] as const).map((name, n) => {
                const k = (['name', 'supplier', 'code', 'dimensions', 'price', 'url','image','material','transparency','currency'] as const)[n]
                return (
                  <label key={k}>
                    {name}
                    <input
                      value={r[k]}
                      onChange={(e) => show(rows.map((x) => (x === r ? { ...r, [k]: e.target.value } : x)))}
                    />
                  </label>
                )
              })}
            </div>
            {r.image && <StudioPhoto src={r.image} alt={r.name}/>}
            <button
              disabled={busy || duplicate || !r.name || (!!r.url && !/^https?:\/\//i.test(r.url))}
              onClick={async () => {
                wait(true)
                try {
                  await add({
                    kind: 'product',
                    title: r.name,
                    url: r.url,
                    supplier: r.supplier,
                    productKey: r.url?productKey(r.url):r.code?'catalog:'+r.supplier.toLowerCase()+':'+r.code:'',
                    image:r.image,
                    facts:{code:r.code,dimensions:r.dimensions,material:r.material,transparency:r.transparency,currency:r.currency,source:[source,file?.name].filter(Boolean).join(' · '),checkedAt:new Date().toISOString()},
                    note: [r.code, r.dimensions, file?.name].filter(Boolean).join(' · '),
                    price: [r.price,r.currency].filter(Boolean).join(' '),
                  })
                  show(rows.filter((x) => r !== x))
                } catch (e) {
                  notify(String(e))
                } finally {
                  wait(false)
                }
              }}
            >
              {duplicate ? 'כבר בספרייה' : 'אישור קליטה לתור'}
            </button>
          </section>
        )
      })}
    </section>
  )
}
