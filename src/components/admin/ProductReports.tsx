import { useState } from 'react'
import { apiFetch } from '../../utils/backend'
import { cardClass, formatDate, secondaryButton, useAdminData } from './shared'

interface Report {
  id: string
  created_at: string
  handled_at: string | null
  status: 'open' | 'handled'
  email: string
  customer_name: string
  package_id: string
  item_name: string
  category: string
  variant: string
  supplier: string
  link: string
}

/** "לא הצלחתי למצוא את המוצר": what customers reported from their shopping list, with what was done about it. */
export function ProductReports() {
  const { data, loading, error, reload, setData } = useAdminData<{ reports?: Report[] }>('/api/admin/product-reports')
  const [showHandled, setShowHandled] = useState(false)
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState('')
  const reports = data?.reports ?? []
  const open = reports.filter((r) => r.status === 'open')
  const shown = showHandled ? reports : open

  const mark = async (report: Report, status: Report['status']) => {
    setBusy(report.id)
    setFailed('')
    try {
      const { report: saved } = await apiFetch<{ report: Report }>(`/api/admin/product-reports/${report.id}`, { body: { status } })
      setData({ reports: reports.map((r) => (r.id === report.id ? { ...r, ...saved } : r)) })
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'העדכון נכשל')
    } finally {
      setBusy('')
    }
  }

  return (
    <section className={cardClass} data-product-reports>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base font-medium text-[#3C3834]">לקוחות שלא מצאו מוצר{data && ` · ${open.length} פתוחים`}</h4>
        <label className="flex min-h-[40px] items-center gap-2 text-sm">
          <input type="checkbox" checked={showHandled} onChange={(e) => setShowHandled(e.target.checked)} /> להציג גם דיווחים שטופלו
        </label>
      </div>
      <p className="mt-1 text-xs leading-5 text-[#6F6A64]">
        כל דיווח נשלח מרשימת הקניות באזור האישי. אחרי שמעדכנים את הקישור במוצר ומשיבים ללקוח במייל, מסמנים ״טופל״. הסימון לא שולח הודעה ללקוח.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[#A05A5A]">
          הדיווחים לא נטענו: {error} <button type="button" className="underline" onClick={() => void reload()}>ניסיון חוזר</button>
        </p>
      )}
      {failed && <p role="alert" className="mt-3 text-sm text-[#A05A5A]">{failed}</p>}
      {loading && !data && <p className="mt-3 text-sm">טוען…</p>}
      {data && !shown.length && <p className="mt-3 text-sm text-[#6F6A64]">{showHandled ? 'עדיין לא התקבלו דיווחים.' : 'אין דיווחים פתוחים.'}</p>}
      <ul className="mt-3 divide-y divide-[#EFE8DF]">
        {shown.map((r) => (
          <li key={r.id} data-report={r.status} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-[#3C3834]">{r.item_name}</p>
              <p className="text-xs leading-5 text-[#6F6A64]">{[r.category, r.variant, r.supplier].filter(Boolean).join(' · ')}</p>
              <p className="text-xs leading-5 text-[#6F6A64]">
                {[r.customer_name, formatDate(r.created_at)].filter(Boolean).join(' · ')} · חבילה <bdi dir="ltr" className="break-all">{r.package_id}</bdi>
              </p>
              {r.status === 'handled' && <p className="text-xs text-[#4F6B47]">טופל ב־{formatDate(r.handled_at)}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {/^https?:\/\//i.test(r.link) && <a className={secondaryButton} href={r.link} target="_blank" rel="noreferrer">הקישור הקודם</a>}
              {r.email && <a className={secondaryButton} href={`mailto:${r.email}?subject=${encodeURIComponent(`${r.item_name} – קישור מעודכן`)}`}>מענה במייל</a>}
              <button type="button" className={secondaryButton} disabled={busy === r.id} onClick={() => void mark(r, r.status === 'open' ? 'handled' : 'open')}>
                {r.status === 'open' ? 'טופל' : 'פתיחה מחדש'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
