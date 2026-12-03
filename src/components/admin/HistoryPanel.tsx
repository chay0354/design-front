import { useState } from 'react'
import { History, Loader2, RotateCcw } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { formatDate } from './shared'

/**
 * Change history of one stored list (theme products, age-wide products …) with
 * restore: puts the list back the way it was before the chosen change.
 */

interface Entry {
  id: string
  action: string
  summary: string
  actor: string
  created_at: string
}

const ACTION_LABEL: Record<string, string> = {
  theme_products_saved: 'שמירת רשימת המוצרים',
  link_replaced: 'החלפת לינק',
  restored: 'שחזור',
  age_shared_saved: 'שמירת מוצרים קבועים',
}

/** Records a change with the data before and after it (never blocks the save). */
export async function logHistory(entityId: string, action: string, summary: string, before: unknown, after: unknown) {
  try {
    await apiFetch('/api/admin/history', { body: { entityId, action, summary, before, after } })
  } catch {
    // History is best-effort.
  }
}

export function HistoryPanel({ entityId, onRestored }: { entityId: string; onRestored: () => void }) {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')

  const load = async () => {
    setOpen(true)
    try {
      const result = await apiFetch<{ entries: Entry[]; error?: string }>(`/api/admin/history?entity=${encodeURIComponent(entityId)}`)
      setEntries(result.entries)
      setNote(result.error ?? '')
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'טעינת ההיסטוריה נכשלה')
      setEntries([])
    }
  }

  const restore = async (entry: Entry) => {
    if (!confirm(`לשחזר את הרשימה למצב שלפני "${entry.summary || ACTION_LABEL[entry.action] || entry.action}" (${formatDate(entry.created_at)})?\nהשחזור עצמו נשמר בהיסטוריה וניתן לבטל אותו.`)) return
    setBusy(entry.id)
    try {
      await apiFetch(`/api/admin/history/${entry.id}/restore`, { body: {} })
      onRestored()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'השחזור נכשל')
    } finally {
      setBusy('')
    }
  }

  if (!open) {
    return (
      <button type="button" className="inline-flex items-center gap-1 text-xs text-[#8B7340] hover:underline" onClick={() => void load()}>
        <History className="h-3.5 w-3.5" /> היסטוריית שינויים ושחזור
      </button>
    )
  }
  return (
    <div className="rounded-sm border border-[#E8DED2] bg-white p-3 text-sm">
      <p className="mb-2 flex items-center gap-1 font-medium text-[#3C3834]">
        <History className="h-4 w-4" /> היסטוריית שינויים
      </p>
      {note && <p className="mb-2 text-xs text-[#8B6A2B]">{note}</p>}
      {!entries ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : entries.length === 0 ? (
        <p className="text-xs text-[#6F6A64]">אין עדיין שינויים שמורים.</p>
      ) : (
        <ul className="divide-y divide-[#F1ECE5]">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-2 py-1.5 text-xs">
              <span className="text-[#6F6A64]">{new Date(entry.created_at).toLocaleString('he-IL')}</span>
              <span className="text-[#3C3834]">{ACTION_LABEL[entry.action] ?? entry.action}</span>
              {entry.summary && <span className="min-w-0 flex-1 truncate text-[#6B6B6B]">{entry.summary}</span>}
              {entry.actor && <span className="text-[#7E7469]">{entry.actor}</span>}
              <button type="button" className="inline-flex items-center gap-1 text-[#8B7340] hover:underline" disabled={busy === entry.id} onClick={() => void restore(entry)}>
                <RotateCcw className="h-3 w-3" /> שחזור למצב שלפני
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
