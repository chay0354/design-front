import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../utils/backend'
import { Badge, cardClass, formatDate, primaryButton, secondaryButton, useAdminData } from './shared'

interface State { uploaded: boolean; open: boolean; at: string; corners: number }

/** Designed Corners: upload the private guide file, review it as customers would see it, then open it. */
export function CornersGuideAdmin() {
  const { data, loading, error, setData } = useAdminData<State>('/api/admin/guides/corners')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState('')
  const run = async (work: () => Promise<State>) => {
    setBusy(true)
    setFailed('')
    try { setData(await work()) } catch (err) { setFailed(err instanceof Error ? err.message : 'הפעולה נכשלה') } finally { setBusy(false) }
  }
  const upload = (file: File) =>
    run(async () => {
      let body: object
      try { body = JSON.parse(await file.text()) as object } catch { throw new Error('זה לא קובץ המדריך. יש לבחור את הקובץ designed-corners-v6.json') }
      return apiFetch<State>('/api/admin/guides/corners', { body })
    })
  return (
    <div className={cardClass} data-corners-admin>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-normal text-[#4A4A4A]">מדריך פינות מעוצבות</h3>
        {data && <Badge tone={data.open ? 'ok' : 'neutral'}>{data.open ? 'פתוח ללקוחות' : data.uploaded ? 'מחכה לאישור' : 'לא הועלה'}</Badge>}
      </div>
      <p className="mt-1 text-xs text-[#6F6A64]">
        {data?.uploaded ? `${data.corners} עמודי תוכן${data.at ? ' · הועלה ' + formatDate(data.at) : ''}. ` : ''}
        לקוחות שרכשו חבילה יראו אותו רק אחרי הפתיחה. העלאה של קובץ חדש סוגרת אותו עד לבדיקה חוזרת.
      </p>
      {loading && <p className="mt-3 text-sm">טוען…</p>}
      {(error || failed) && <p role="alert" className="mt-3 text-sm text-red-700">{failed || error}</p>}
      {data && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className={`${data.uploaded ? secondaryButton : primaryButton} cursor-pointer focus-within:outline focus-within:outline-2`}>
            {busy ? 'רגע…' : data.uploaded ? 'החלפת הקובץ' : 'העלאת קובץ המדריך'}
            <input type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void upload(file)
            }} />
          </label>
          {data.uploaded && (
            <>
              <Link className={secondaryButton} to="/guides/corners" target="_blank">בדיקת המדריך</Link>
              <button type="button" className={data.open ? secondaryButton : primaryButton} disabled={busy}
                onClick={() => run(() => apiFetch<State>('/api/admin/guides/corners/open', { body: { open: !data.open } }))}>
                {data.open ? 'סגירה ללקוחות' : 'אישור ופתיחה ללקוחות'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
