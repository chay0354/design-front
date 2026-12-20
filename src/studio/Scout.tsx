import { FilePicker } from './FilePicker'
import { useState } from 'react'
import { apiFetch } from '../utils/backend'
import { productKey } from '../utils/productKey'
import type { Add } from './Intake'
import type { Product } from './model'
import { localMatches, productText } from './search'
import { readCatalog, emptyRow, type CatalogRow } from './catalog'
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
  const [report,setReport]=useState<{at:string;candidateIds:string[];counts:{category:string;approved:number}[];missingPrices:number;missingImages:number;products:number}>()
  const [background,setBackground]=useState<string|null>(null)
  const [source,setSource]=useState('')
  const [supplier,setSupplier]=useState('')
  const [terms,acceptTerms]=useState(false)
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
      <div className="db-fields"><label>שם ספק<input value={supplier} onChange={e=>setSupplier(e.target.value)} placeholder="נירלט / Blinds for You / ספק אחר"/></label><label>קישור מקור רשמי / גרסה<input value={source} onChange={e=>setSource(e.target.value)}/></label></div>
      <label className="db-check"><input type="checkbox" checked={terms} onChange={e=>acceptTerms(e.target.checked)}/> הקטלוג ממקור רשמי המותר לשימוש</label>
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
