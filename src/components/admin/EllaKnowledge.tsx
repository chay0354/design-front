import { useState } from 'react'
import { apiFetch } from '../../utils/backend'
import { EllaChat, type EllaRoom } from '../EllaChat'
import { Badge, cardClass, formatDate, inputClass, primaryButton, secondaryButton, useAdminData } from './shared'

interface EllaRecord { id: string; topic: string; source: string; revision: string; status: 'draft' | 'approved'; text: string; core?: boolean; approvedAt: string; approvedBy: string }
interface View { enabled?: boolean; open?: boolean; missing?: string[]; records?: EllaRecord[] }

/** What Ella knows: every record with its source and version. Only an approved record is ever used with customers. */
export function EllaKnowledge() {
  const { data, loading, error, setData } = useAdminData<View>('/api/ella/knowledge')
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<EllaRoom[] | null>(null)
  const records = data?.records ?? []
  const missing = data?.missing ?? []

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key)
    setFailed('')
    try { await work() } catch (err) { setFailed(err instanceof Error ? err.message : 'השמירה נכשלה') } finally { setBusy('') }
  }
  const save = (r: EllaRecord, body: { status?: string; text?: string }) =>
    run(r.id, async () => {
      setData(await apiFetch<View>(`/api/ella/knowledge/${r.id}`, { body }))
      setDrafts(({ [r.id]: _done, ...rest }) => rest)
    })

  return (
    <section className={`${cardClass} mx-auto max-w-3xl`} data-ella-knowledge>
      <h2 className="text-xl font-light text-[#4A4A4A]">אלה: הידע המקצועי</h2>
      <p className="mt-1 text-sm text-[#6F6A64]">אלה משתמשת מול לקוחות רק ברשומות שאושרו. שינוי נוסח מחזיר את הרשומה לטיוטה עד לאישור נוסף.</p>
      {loading && <p className="mt-3 text-sm">טוען…</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {data && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Badge tone={data.open ? 'ok' : 'neutral'}>{data.open ? 'פתוחה ללקוחות' : 'סגורה ללקוחות'}</Badge>
            <button type="button" className={data.enabled ? secondaryButton : primaryButton} disabled={!!busy || (!data.enabled && missing.length > 0)}
              onClick={() => run('enabled', async () => setData(await apiFetch<View>('/api/ella/enabled', { body: { enabled: !data.enabled } })))}>
              {data.enabled ? 'סגירה ללקוחות' : 'פתיחה ללקוחות'}
            </button>
            <button type="button" className={secondaryButton} disabled={!!busy}
              onClick={() => run('preview', async () => setPreview((await apiFetch<{ rooms?: EllaRoom[] }>('/api/ella/status?preview=1')).rooms ?? []))}>
              שיחת ניסיון לצוות
            </button>
          </div>
          {missing.length > 0 && <p className="mt-3 text-sm text-[#6F6A64]">לפני הפתיחה צריך לאשר: {missing.join(', ')}.</p>}
          {failed && <p role="alert" className="mt-3 text-sm text-red-700">{failed}</p>}
          <div className="mt-4 divide-y divide-[#E8DED2] border-y border-[#E8DED2]">
            {records.map((r) => {
              const text = drafts[r.id] ?? r.text
              const changed = text.trim() !== r.text
              return (
                <details key={r.id} data-ella-record={r.status}>
                  <summary className="flex min-h-[48px] cursor-pointer flex-wrap items-center gap-2 py-2">
                    <span className="flex-1">{r.topic}</span>
                    {r.core && <small className="text-[#6F6A64]">נדרש לפתיחה</small>}
                    <Badge tone={r.status === 'approved' ? 'ok' : 'warn'}>{r.status === 'approved' ? 'אושר' : 'טיוטה'}</Badge>
                  </summary>
                  <textarea aria-label={'נוסח: ' + r.topic} className={inputClass} rows={6} maxLength={3000} value={text} onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))} />
                  <p className="mt-1 text-xs break-words text-[#6F6A64]">
                    מקור: {r.source} · גרסה <bdi>{r.revision}</bdi>
                    {r.approvedAt && ` · אושר ${formatDate(r.approvedAt)}${r.approvedBy ? ' על ידי ' + r.approvedBy : ''}`}
                  </p>
                  <div className="my-3 flex flex-wrap gap-2">
                    {changed && <button type="button" className={primaryButton} disabled={!!busy || !text.trim()} onClick={() => save(r, { text })}>שמירת הנוסח כטיוטה</button>}
                    {!changed && r.status === 'draft' && <button type="button" className={primaryButton} disabled={!!busy} onClick={() => save(r, { status: 'approved' })}>אישור הידע</button>}
                    {!changed && r.status === 'approved' && <button type="button" className={secondaryButton} disabled={!!busy} onClick={() => save(r, { status: 'draft' })}>החזרה לטיוטה</button>}
                  </div>
                </details>
              )
            })}
          </div>
        </>
      )}
      {preview && <EllaChat rooms={preview} preview onClose={() => setPreview(null)} />}
    </section>
  )
}
