import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Loader2, PencilLine, RotateCcw } from 'lucide-react'
import { resetSiteText, saveSiteText, setEditingTexts, useSiteTexts } from '../../data/siteTexts'
import { cardClass, inputClass, labelClass, primaryButton } from './shared'
import { readFooterConfig, type FooterConfig, type FooterLink } from '../Footer'

const PAGES: { prefix: string; label: string; path: string }[] = [
  { prefix: 'home', label: 'עמוד הבית', path: '/' },
  { prefix: 'about', label: 'אודות', path: '/about' },
  { prefix: 'faq2', label: 'לפני שרוכשים (שאלות ותשובות)', path: '/faq' },
  { prefix: 'guides', label: 'כל מדריכי היישום', path: '/tips' },
  { prefix: 'gift', label: 'שובר מתנה', path: '/gift' },
  { prefix: 'questionnaire.theme', label: 'שאלון — בחירת נושא', path: '/questionnaire?editTheme=1' },
  { prefix: 'questionnaire', label: 'שאלון (תמונות הקיר המרכזי)', path: '/questionnaire?editWall=1' },
  { prefix: 'terms', label: 'תקנון', path: '/terms' },
  { prefix: 'privacy', label: 'מדיניות פרטיות', path: '/privacy' },
]

/** Admin › טקסטים באתר: opens a page in edit mode, and lists the texts that were changed. */
export function SiteTextsTab({ embedded = false }: { embedded?: boolean }) {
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
  // Footer and social settings have their own form below.
  const changed = Object.entries(saved).filter(([key]) => key !== 'footer.config' && key !== 'ai.styles' && key !== 'ai.replacements' && key !== 'ai.media' && key !== 'ai.notes' && key !== 'help.knowledge' && !key.startsWith('social.'))

  return (
    <div className="space-y-4">
      {embedded ? (
        <div className={cardClass} data-manual-edit>
          <h4 className="text-base font-medium text-[#4A4A4A]">עריכה ידנית של טקסטים ותמונות</h4>
          <p className="mt-1 text-xs leading-5 text-[#6F6A64]">אם מעדיפים להקליד בעצמך: העמוד נפתח במצב עריכה, כל טקסט ותמונה שאפשר לשנות מסומנים, ובסוף "שמירה" בפס התחתון.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PAGES.map((page) => (
              <button key={page.prefix} type="button" onClick={() => open(page.path)} className="inline-flex items-center gap-1.5 rounded-full border border-[#E8DED2] bg-white px-3 py-1.5 text-xs hover:bg-[#F9F7F4]">
                <PencilLine className="h-3.5 w-3.5 text-[#8B7340]" /> {page.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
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
                <span className="flex items-center gap-2 text-xs text-[#6F6A64]">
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
        </>
      )}

      <FooterForm />

      <HelpKnowledgeForm />

      <div className={cardClass}>
        <h4 className="mb-2 text-base font-medium text-[#4A4A4A]">טקסטים ותמונות ששונו ({changed.length})</h4>
        {changed.length === 0 ? (
          <p className="text-sm text-[#6F6A64]">עדיין לא שונו טקסטים — האתר מציג את הטקסטים המקוריים.</p>
        ) : (
          <ul className="divide-y divide-[#EFE8DF]">
            {changed.map(([key, text]) => (
              <li key={key} className="flex items-start gap-3 py-2 text-sm" data-site-text-row={key}>
                <span className="w-28 shrink-0 text-xs text-[#7E7469]">{PAGES.find((p) => key.startsWith(`${p.prefix}.`))?.label ?? key}</span>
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

/** The footer of every page: links, contact details, copyright, social addresses. */
function FooterForm() {
  const { saved } = useSiteTexts()
  const [config, setConfig] = useState<FooterConfig>(() => readFooterConfig(saved))
  const [state, setState] = useState('')
  const [dirty, setDirty] = useState(false)
  const set = (partial: Partial<FooterConfig>) => {
    setConfig((c) => ({ ...c, ...partial }))
    setDirty(true)
    setState('')
  }
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const bad = (v: string) => Boolean(v.trim()) && !/^https?:\/\/\S+$/.test(v.trim())
  const save = async () => {
    if (bad(config.instagram) || bad(config.facebook) || bad(config.tiktok)) return setState('כתובת של רשת חברתית צריכה להתחיל ב-https://')
    if (config.links.some((l) => !l.label.trim() || !l.url.trim())) return setState('לכל קישור צריך טקסט וכתובת')
    setState('שומרים…')
    try {
      await saveSiteText('footer.config', JSON.stringify({ ...config, links: config.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })) }))
      setDirty(false)
      setState('נשמר ✓ — התחתית עודכנה בכל עמודי האתר')
    } catch (err) {
      setState(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }
  const updateLink = (i: number, partial: Partial<FooterLink>) => set({ links: config.links.map((l, idx) => (idx === i ? { ...l, ...partial } : l)) })
  return (
    <div className={cardClass} data-footer-form>
      <h4 className="mb-1 text-base font-medium text-[#4A4A4A]">כותרת תחתונה (בכל העמודים)</h4>
      <p className="mb-3 text-xs text-[#6F6A64]">הקישורים, פרטי הקשר והרשתות החברתיות שבתחתית האתר. אייקוני אינסטגרם ופייסבוק תמיד מופיעים, והופכים לקישור כשיש להם כתובת. טיקטוק מופיע רק כשיש לו כתובת.</p>
      <p className={labelClass}>קישורים</p>
      <div className="space-y-2">
        {config.links.map((l, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input className={`${inputClass} min-w-0 flex-1`} value={l.label} onChange={(e) => updateLink(i, { label: e.target.value })} placeholder="טקסט הקישור" aria-label={`טקסט קישור ${i + 1}`} />
            <input className={`${inputClass} min-w-0 flex-1 text-left`} dir="ltr" value={l.url} onChange={(e) => updateLink(i, { url: e.target.value })} placeholder="/about או https://…" aria-label={`כתובת קישור ${i + 1}`} />
            <button type="button" className="text-xs text-[#A05A5A] hover:underline" onClick={() => set({ links: config.links.filter((_, idx) => idx !== i) })}>
              הסרה
            </button>
          </div>
        ))}
        <button type="button" className="text-xs text-[#8B7340] hover:underline" onClick={() => set({ links: [...config.links, { label: '', url: '' }] })}>
          + הוספת קישור
        </button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label>
          <span className={labelClass}>אימייל ליצירת קשר</span>
          <input className={`${inputClass} text-left`} dir="ltr" value={config.email} onChange={(e) => set({ email: e.target.value })} />
        </label>
        <label>
          <span className={labelClass}>טלפון (לא חובה)</span>
          <input className={`${inputClass} text-left`} dir="ltr" value={config.phone} onChange={(e) => set({ phone: e.target.value })} />
        </label>
        <label className="sm:col-span-2">
          <span className={labelClass}>שורת זכויות יוצרים</span>
          <input className={inputClass} value={config.copyright} onChange={(e) => set({ copyright: e.target.value })} />
        </label>
        <label>
          <span className={labelClass}>אינסטגרם</span>
          <input className={`${inputClass} text-left`} dir="ltr" placeholder="https://www.instagram.com/…" value={config.instagram} onChange={(e) => set({ instagram: e.target.value })} aria-label="כתובת אינסטגרם" />
        </label>
        <label>
          <span className={labelClass}>פייסבוק</span>
          <input className={`${inputClass} text-left`} dir="ltr" placeholder="https://www.facebook.com/…" value={config.facebook} onChange={(e) => set({ facebook: e.target.value })} aria-label="כתובת פייסבוק" />
        </label>
        <label>
          <span className={labelClass}>טיקטוק</span>
          <input className={`${inputClass} text-left`} dir="ltr" placeholder="https://www.tiktok.com/@…" value={config.tiktok} onChange={(e) => set({ tiktok: e.target.value })} aria-label="כתובת טיקטוק" />
        </label>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button type="button" className={primaryButton} onClick={() => void save()}>
          שמירת התחתית
        </button>
        {dirty && !state && <span className="text-xs text-[#8B6A2B]">יש שינויים שלא נשמרו</span>}
        {state && <span className="text-xs text-[#55634A]">{state}</span>}
      </div>
    </div>
  )
}

/** What the site's help bot should also know (hours, news, answers the team wants it to give). */
function HelpKnowledgeForm() {
  const { saved } = useSiteTexts()
  const [value, setValue] = useState(() => saved['help.knowledge'] || '')
  const [state, setState] = useState('')
  const save = async () => {
    setState('שומרים…')
    try {
      await saveSiteText('help.knowledge', value.trim())
      setState('נשמר ✓ — הבוט יענה לפי זה תוך דקה')
    } catch (err) {
      setState(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }
  return (
    <div className={cardClass} data-help-knowledge>
      <h4 className="mb-1 text-base font-medium text-[#4A4A4A]">בוט שירות הלקוחות</h4>
      <p className="mb-3 text-xs leading-5 text-[#6F6A64]">
        הבוט באתר עונה לפי השאלות והתשובות, המחירים ופרטי הקשר שבתחתית. כאן אפשר להוסיף מידע שתרצי שיידע — שעות מענה, מבצע פעיל, תשובה לשאלה שחוזרת.
      </p>
      <textarea className={`${inputClass} min-h-[110px]`} value={value} onChange={(e) => { setValue(e.target.value); setState('') }} maxLength={4000} aria-label="מידע נוסף לבוט" placeholder="לדוגמה: עונים במייל בימים א׳–ה׳ עד 17:00." />
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className={primaryButton} onClick={() => void save()}>שמירה</button>
        {state && <span className="text-xs text-[#55634A]">{state}</span>}
      </div>
    </div>
  )
}
