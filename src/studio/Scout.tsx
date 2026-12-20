import { FilePicker } from './FilePicker'
import { useState } from 'react'
import { apiFetch } from '../utils/backend'
import { productKey } from '../utils/productKey'
import type { Add } from './Intake'
import type { Product } from './model'

type Row = { name: string; supplier: string; code: string; dimensions: string; price: string; url: string }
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
  const [busy, wait] = useState(false)
  const [message, notify] = useState('')
  async function request(catalog: boolean) {
    if (file && file.size > 2700000) {
      notify('יש לבחור קובץ עד 2.7MB')
      return
    }
    if (!confirm('לשלוח את הנתונים למנוע ה־AI של הסטודיו? ייתכן חיוב לפי שימוש.')) return
    wait(true)
    notify('')
    try {
      const candidates = pool.filter((p) => p.status !== 'rejected').slice(0, 150)
      const result = await apiFetch<{ rows?: Row[]; indices?: number[] }>('/api/admin/studio/scout', {
        body: {
          catalog,
          brief,
          file: file ? await data(file) : undefined,
          products: catalog
            ? []
            : candidates.map((p) => [p.title, p.category, p.tags, p.supplier, p.price, p.variant].join(' · ')),
        },
      })
      if (catalog) {
        show(result.rows ?? [])
        notify('נמצאו ' + (result.rows?.length ?? 0) + ' מוצרים. יש לאמת את הנתונים מול המקור לפני שמירה.')
      } else {
        const ids = (result.indices ?? []).map((i) => candidates[i]?.id).filter(Boolean)
        rank(ids)
        notify('נמצאו ' + ids.length + ' התאמות. אפשר לעבור בין מצבי האישור.')
      }
    } catch (e) {
      notify(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <section className="db-block db-panel">
      <h3>חיפוש לפי השראה וייבוא קטלוגים</h3>
      <p>חיפוש בין 150 המוצרים האחרונים שלא נדחו, לפי תיאור או תמונת השראה. לייבוא קטלוג ניתן לבחור PDF או תמונה.</p>
      <textarea
        value={brief}
        onChange={(e) => describe(e.target.value)}
        placeholder="לדוגמה, מנורת עץ טבעי לחדר תינוקות"
      />
      <FilePicker caption="בחירת תמונה או PDF"
        accept="image/jpeg,image/webp,image/png,application/pdf"
        onChange={(e) => choose(e.target.files?.[0])}
      />
      <div className="db-row">
        <button disabled={busy || (!brief && !file) || file?.type === 'application/pdf'} onClick={() => request(false)}>
          חיפוש חכם בספרייה
        </button>
        <button disabled={busy || !file} onClick={() => request(true)}>
          חילוץ קטלוג לבדיקה
        </button>
      </div>
      <p>{busy ? 'בעבודה…' : message}</p>
      {rows.map((r, i) => {
        const duplicate = !!r.url && pool.some((p) => productKey(p.url) === productKey(r.url))
        return (
          <section className="db-block" key={i}>
            <div className="db-fields">
              {(['שם', 'ספק', 'קוד', 'מידות', 'מחיר', 'קישור'] as const).map((name, n) => {
                const k = (['name', 'supplier', 'code', 'dimensions', 'price', 'url'] as const)[n]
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
                    productKey: productKey(r.url),
                    note: [r.code, r.dimensions, file?.name].filter(Boolean).join(' · '),
                    price: r.price,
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
