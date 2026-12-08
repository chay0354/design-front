import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { deleteAiStyle, setAiAssistantOpen, setAiStyleEnabled, useAiStyles } from '../../data/aiStyles'
import { cardClass, primaryButton } from './shared'
import { SiteTextsTab } from './SiteTextsTab'
import { SiteAgentChat } from './SiteAgentChat'

const PAGES: { label: string; path: string }[] = [
  { label: 'עמוד הבית', path: '/' },
  { label: 'השאלון', path: '/questionnaire' },
  { label: 'שאלות נפוצות', path: '/faq' },
  { label: 'אודות', path: '/about' },
  { label: 'טיפים ליישום', path: '/tips' },
  { label: 'שובר מתנה', path: '/gift' },
  { label: 'תקנון', path: '/terms' },
  { label: 'מדיניות פרטיות', path: '/privacy' },
  { label: 'התחברות', path: '/login' },
]

/** Admin › סוכן האתר: one AI agent on the live site for design, texts and images; lists what was published. */
export function SiteAgentTab() {
  const navigate = useNavigate()
  const changes = useAiStyles()
  const [busy, setBusy] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const open = (path: string) => {
    setAiAssistantOpen(true)
    navigate(path)
  }
  const run = async (id: string, action: () => Promise<void>) => {
    setBusy(id)
    try {
      await action()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-4" data-ai-design-tab>
      <header>
        <h3 className="flex items-center gap-2 text-2xl font-light text-[#3C3834]">
          סוכן העריכה של האתר
        </h3>
        <p className="mt-1 text-sm leading-6 text-[#6B6B6B]">
          כותבים מה לשנות באתר, טקסט, תמונה, צבע, גודל, והסוכן משנה מיד. אפשר להעלות תמונות, סרטונים וקבצי PDF ולבקש לשים אותם באתר. כל שינוי אפשר לבטל בלחיצה.
        </p>
        <video
          src="https://yblrhjwqxpbrtxjigbdy.supabase.co/storage/v1/object/public/package-images/site-media/ae06ae86-662b-4a13-bb3e-d36d5f2e005f.mp4"
          controls
          playsInline
          preload="metadata"
          aria-label="תצוגה מקדימה של הסרטון שהועלה"
          className="mt-3 w-full rounded-sm border border-[#E8DED2]"
        />
      </header>

      <SiteAgentChat />

      <details className={cardClass}>
        <summary className="cursor-pointer text-sm text-[#5A544E]">רוצים לראות את השינוי על העמוד לפני שהוא עולה? פתיחת הסוכן מתוך עמוד באתר</summary>
        <p className="mt-2 mb-3 text-xs leading-5 text-[#6F6A64]">בדרך הזו השינוי מופיע קודם רק אצלך, ועולה לכולם אחרי "פרסום לכולם". אפשר גם לבחור חלק בעמוד בלחיצה.</p>
        <div className="grid gap-2 sm:grid-cols-3" data-agent-pages>
          {PAGES.map((page) => (
            <button key={page.path} type="button" onClick={() => open(page.path)} className="flex items-center justify-between rounded-sm border border-[#E8DED2] bg-white px-3 py-2.5 text-right text-sm hover:bg-[#F9F7F4]">
              {page.label}
              <ExternalLink className="h-3.5 w-3.5 text-[#6F6A64]" />
            </button>
          ))}
        </div>
        <button type="button" className={`${primaryButton} mt-3`} onClick={() => open('/')}>
          <Sparkles className="h-4 w-4" /> פתיחת הסוכן באתר
        </button>
      </details>

      <div className={cardClass}>
        <h4 className="mb-2 text-base font-medium text-[#4A4A4A]">שינויי עיצוב שפורסמו ({changes.length})</h4>
        {changes.length === 0 ? (
          <p className="text-sm text-[#6F6A64]">עדיין אין שינויים. האתר מוצג בעיצוב המקורי.</p>
        ) : (
          <ul className="divide-y divide-[#EFE8DF]">
            {[...changes].reverse().map((change) => (
              <li key={change.id} className="py-3" data-ai-change={change.id}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#3C3834]">{change.request}</p>
                    <p className="mt-0.5 text-xs leading-5 text-[#6F6A64]">{change.summary}</p>
                    <p className="mt-0.5 text-[11px] text-[#9A938A]">
                      {change.scope === 'site' ? 'בכל האתר' : `בעמוד ${change.path}`} · {new Date(change.createdAt).toLocaleString('he-IL')}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-sm text-[#4A4A4A]">
                    <input
                      type="checkbox"
                      checked={change.enabled}
                      disabled={busy === change.id}
                      onChange={(e) => void run(change.id, () => setAiStyleEnabled(change.id, e.target.checked))}
                    />
                    פעיל
                  </label>
                  <button type="button" onClick={() => setShown(shown === change.id ? null : change.id)} className="text-xs text-[#6F6A64] underline">
                    {shown === change.id ? 'הסתרת הקוד' : 'הקוד'}
                  </button>
                  <button
                    type="button"
                    aria-label="מחיקת השינוי"
                    disabled={busy === change.id}
                    onClick={() => confirm('למחוק את השינוי? העמוד יחזור למצב שלפניו.') && void run(change.id, () => deleteAiStyle(change.id))}
                    className="text-[#A05A5A]"
                  >
                    {busy === change.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
                {shown === change.id && <pre dir="ltr" className="mt-2 max-h-60 overflow-auto rounded-sm bg-[#F7F4EF] p-2 text-[11px] leading-5 text-[#4A4A4A]">{change.css}</pre>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <SiteTextsTab embedded />
    </div>
  )
}
