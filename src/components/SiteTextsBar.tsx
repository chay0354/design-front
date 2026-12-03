import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Loader2, PencilLine, RotateCcw, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { discardPendingTexts, savePendingTexts, useSiteTexts } from '../data/siteTexts'

/** Floating bar while the admin edits site texts on the pages themselves. */
export function SiteTextsBar() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { editing, pending } = useSiteTexts()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const count = Object.keys(pending).length
  useEffect(() => {
    if (!editing || !count) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editing, count])
  if (!editing || !user?.isAdmin) return null
  const save = async () => {
    setSaving(true)
    setMessage('')
    try {
      await savePendingTexts()
      setMessage('נשמר — הטקסטים באתר עודכנו')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'השמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }
  const exit = () => {
    if (count && !confirm('יש שינויים שלא נשמרו. לצאת בלי לשמור?')) return
    // The admin page turns edit mode off when it opens (turning it off here would redirect to the dashboard first).
    discardPendingTexts()
    navigate('/admin?tab=texts')
  }
  return (
    <div dir="rtl" className="fixed inset-x-0 bottom-0 z-[60] border-t border-[#E8DED2] bg-white/95 px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 text-sm text-[#4A4A4A]">
        <PencilLine className="h-4 w-4 text-[#8B7340]" />
        <span className="font-medium">מצב עריכת טקסטים</span>
        <span className="text-xs text-[#8B8B8B]">לוחצים על טקסט מסומן ומקלידים. מעבר בין עמודים שומר את השינויים עד השמירה.</span>
        <span className="mr-auto" />
        {message && <span className="text-xs text-[#55634A]">{message}</span>}
        <button type="button" disabled={!count || saving} onClick={() => void save()} className="inline-flex items-center gap-1.5 rounded-full bg-[#4A4A4A] px-4 py-1.5 text-white disabled:opacity-40">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          שמירה{count ? ` (${count})` : ''}
        </button>
        {count > 0 && (
          <button type="button" onClick={discardPendingTexts} className="inline-flex items-center gap-1 text-[#A05A5A]">
            <RotateCcw className="h-3.5 w-3.5" /> ביטול השינויים
          </button>
        )}
        <button type="button" onClick={exit} className="inline-flex items-center gap-1 text-[#6B6B6B]">
          <X className="h-3.5 w-3.5" /> יציאה
        </button>
      </div>
    </div>
  )
}
