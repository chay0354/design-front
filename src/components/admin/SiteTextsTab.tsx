import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Loader2, PencilLine, RotateCcw } from 'lucide-react'
import { resetSiteText, saveSiteText, setEditingTexts, useSiteTexts } from '../../data/siteTexts'
import { cardClass, inputClass, primaryButton, secondaryButton } from './shared'

const PAGES: { prefix: string; label: string; path: string }[] = [
  { prefix: 'home', label: 'עמוד הבית', path: '/' },
  { prefix: 'about', label: 'אודות', path: '/about' },
  { prefix: 'faq', label: 'שאלות נפוצות', path: '/faq' },
  { prefix: 'tips', label: 'טיפים ליישום', path: '/tips' },
  { prefix: 'gift', label: 'שובר מתנה', path: '/gift' },
  { prefix: 'terms', label: 'תקנון', path: '/terms' },
  { prefix: 'privacy', label: 'מדיניות פרטיות', path: '/privacy' },
  { prefix: 'footer', label: 'כותרת תחתונה (בכל העמודים)', path: '/about' },
]

/** Admin › טקסטים באתר: opens a page in edit mode, and lists the texts that were changed. */
export function SiteTextsTab() {
  const navigate = useNavigate()
  const { saved } = useSiteTexts()
  const [busy, setBusy] = useState('')
  const open = (path: string) => {
    setEditingTexts(true)
    navigate(path)
  }
  const reset = async (key: string) => {
    if (!confirm('להחזיר את הטקסט המקורי?')) return
    setBusy(key)
    try {
      await resetSiteText(key)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy('')
    }
  }
  const changed = Object.entries(saved)

  return (
    <div className="space-y-4">
      <header>
        <h3 className="text-2xl font-light text-[#3C3834]">טקסטים באתר</h3>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          בוחרים עמוד, הוא נפתח במצב עריכה: כל טקסט שאפשר לשנות מסומן במסגרת מקווקווה. לוחצים, מקלידים, ובסוף "שמירה" בפס התחתון.
        </p>
      </header>
      <div className={cardClass}>
        <div className="grid gap-2 sm:grid-cols-2">
          {PAGES.map((page) => {
            const count = changed.filter(([key]) => key.startsWith(`${page.prefix}.`)).length
            return (
              <button key={page.prefix} type="button" onClick={() => open(page.path)} className="flex items-center justify-between rounded-sm border border-[#E8DED2] bg-white px-3 py-2.5 text-right text-sm hover:bg-[#F9F7F4]">
                <span className="flex items-center gap-2">
                  <PencilLine className="h-4 w-4 text-[#8B7340]" />
                  {page.label}
                </span>
                <span className="flex items-center gap-2 text-xs text-[#8B8B8B]">
                  {count > 0 && <span className="rounded-full bg-[#F3EDE5] px-2 py-0.5 text-[#8B7340]">{count} שונו</span>}
                  <ExternalLink className="h-3.5 w-3.5" />
                </span>
              </button>
            )
          })}
        </div>
        <button type="button" className={`${primaryButton} mt-3`} onClick={() => open('/')}>
          <PencilLine className="h-4 w-4" /> כניסה למצב עריכה באתר
        </button>
      </div>

      <SocialLinksForm />

      <div className={cardClass}>
        <h4 className="mb-2 text-base font-medium text-[#4A4A4A]">טקסטים ששונו ({changed.length})</h4>
        {changed.length === 0 ? (
          <p className="text-sm text-[#8B8B8B]">עדיין לא שונו טקסטים — האתר מציג את הטקסטים המקוריים.</p>
        ) : (
          <ul className="divide-y divide-[#EFE8DF]">
            {changed.map(([key, text]) => (
              <li key={key} className="flex items-start gap-3 py-2 text-sm" data-site-text-row={key}>
                <span className="w-28 shrink-0 text-xs text-[#A39A8F]">{PAGES.find((p) => key.startsWith(`${p.prefix}.`))?.label ?? key}</span>
                <span className="flex-1 whitespace-pre-line text-[#3C3834]">{text}</span>
                <button type="button" disabled={busy === key} onClick={() => void reset(key)} className="inline-flex shrink-0 items-center gap-1 text-xs text-[#A05A5A] hover:underline">
                  {busy === key ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />} החזרה למקור
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/** The studio's Instagram / Facebook addresses — the icons in the home page footer. */
function SocialLinksForm() {
  const { saved } = useSiteTexts()
  const [instagram, setInstagram] = useState(saved['social.instagram'] ?? '')
  const [facebook, setFacebook] = useState(saved['social.facebook'] ?? '')
  const [state, setState] = useState('')
  const valid = (v: string) => !v.trim() || /^https?:\/\/\S+$/.test(v.trim())
  const save = async () => {
    if (!valid(instagram) || !valid(facebook)) return setState('כתובת צריכה להתחיל ב-https://')
    setState('שומרים…')
    try {
      await saveSiteText('social.instagram', instagram)
      await saveSiteText('social.facebook', facebook)
      setState('נשמר — האייקונים מופיעים בתחתית דף הבית')
    } catch (err) {
      setState(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }
  return (
    <div className={cardClass}>
      <h4 className="mb-1 text-base font-medium text-[#4A4A4A]">רשתות חברתיות</h4>
      <p className="mb-3 text-xs text-[#8B8B8B]">הכתובות של העמודים של הסטודיו. אייקון מופיע בתחתית דף הבית רק כשיש לו כתובת.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={`${inputClass} text-left`} dir="ltr" placeholder="https://www.instagram.com/…" value={instagram} onChange={(e) => setInstagram(e.target.value)} aria-label="כתובת אינסטגרם" />
        <input className={`${inputClass} text-left`} dir="ltr" placeholder="https://www.facebook.com/…" value={facebook} onChange={(e) => setFacebook(e.target.value)} aria-label="כתובת פייסבוק" />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className={secondaryButton} onClick={() => void save()}>
          שמירת הקישורים
        </button>
        {state && <span className="text-xs text-[#6B6B6B]">{state}</span>}
      </div>
    </div>
  )
}
