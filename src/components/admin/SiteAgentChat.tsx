import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, RefreshCw, RotateCcw, Send, X } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { useData } from '../../contexts/DataContext'
import { deleteAiStyle, publishAiStyle, publishedCss, useAiStyles } from '../../data/aiStyles'
import { getSiteTexts, saveSiteTextsBatch, useSiteTexts } from '../../data/siteTexts'
import { forgetSiteSnapshot, snapshotAdmin, snapshotSite } from '../../utils/siteSnapshot'
import { addReplacements, removeReplacements } from '../../data/textReplacements'
import { compressPhoto } from '../RoomVisualizer'
import { readFooterConfig } from '../Footer'

/**
 * The site agent, as simple as it gets: one box. She writes what to change anywhere on the site
 * (a text, a picture, a color, a size…), may attach pictures, and the change is made at once.
 * Every change has an undo button.
 */

interface Attachment {
  id: string
  name: string
  url: string
  dataUrl: string
}
interface Undo {
  /** A change to the site's code (undone with a new commit). */
  codeSha?: string
  styleId?: string
  replacementIds?: string[]
  previous: Record<string, string | null>
}
interface Turn {
  role: 'admin' | 'assistant'
  text: string
  images?: string[]
  undo?: Undo
  undone?: boolean
  /** What the code agent did (searched, read, edited). */
  steps?: string[]
  /** Code changes: being published, published, or failed (and undone). */
  deploy?: 'pending' | 'success' | 'failure'
}
interface Answer {
  css: string
  texts: Record<string, string>
  images: Record<string, string>
  replacements?: { find: string; replace: string; page: string }[]
  summary: string
  scope: 'page' | 'site'
  needsCode?: boolean
}
interface CodeStep {
  done: boolean
  committed?: boolean
  sha?: string
  summary?: string
  activity?: string[]
  state?: unknown
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const MAX_ATTACHMENTS = 4
const EXAMPLES = ['תשני את הכותרת בעמוד הבית ל"חדר שגדל איתם"', 'הכפתורים באתר בצבע ירוק מרווה', 'תחליפי את התמונה בעמוד אודות לתמונה ששלחתי', 'תוסיפי לתחתית את מספר הטלפון 050-0000000']

export function SiteAgentChat() {
  const { uploadImage } = useData()
  const { saved } = useSiteTexts()
  const changes = useAiStyles()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attaching, setAttaching] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [work, setWork] = useState<string[]>([])
  const fileInput = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight)
  }, [turns, busy])

  const attach = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/')).slice(0, MAX_ATTACHMENTS - attachments.length)
    if (!images.length) return
    setAttaching(true)
    setError('')
    try {
      const added: Attachment[] = []
      for (const file of images) {
        // A small copy for the AI to look at; the full picture is uploaded so it can go on the site.
        const [dataUrl, url] = await Promise.all([compressPhoto(file), uploadImage(file)])
        added.push({ id: Math.random().toString(36).slice(2, 9), name: file.name, url, dataUrl })
      }
      setAttachments((l) => [...l, ...added].slice(0, MAX_ATTACHMENTS))
    } catch {
      setError('העלאת התמונה נכשלה, נסו שוב')
    } finally {
      setAttaching(false)
    }
  }

  const send = async () => {
    const request = input.trim()
    if ((!request && !attachments.length) || busy || attaching) return
    const sent = attachments
    const history = turns.map(({ role, text }) => ({ role, text }))
    setInput('')
    setAttachments([])
    setError('')
    setTurns((t) => [...t, { role: 'admin', text: request, images: sent.map((a) => a.dataUrl) }])
    try {
      setBusy('קורא את האתר…')
      const pages = [...(await snapshotSite()), snapshotAdmin()]
      setBusy('עובד על זה…')
      const answer = await apiFetch<Answer>('/api/admin/ai-design/style', {
        body: {
          request,
          pages,
          history,
          footer: JSON.stringify(readFooterConfig(saved)),
          publishedCss: publishedCss(changes),
          attachments: sent.map(({ name, url, dataUrl }) => ({ name, url, dataUrl })),
        },
      })
      if (answer.needsCode) {
        await changeCode(request, history, pages.find((p) => p.path === '/admin')?.visible ?? [], sent)
        return
      }
      const values = { ...(answer.texts ?? {}), ...(answer.images ?? {}) }
      let undo: Undo | undefined
      const replacements = answer.replacements ?? []
      if (answer.css || Object.keys(values).length || replacements.length) {
        setBusy('משנה באתר…')
        const before = getSiteTexts()
        const previous = Object.fromEntries(Object.keys(values).map((k) => [k, before[k] ?? null]))
        if (Object.keys(values).length) await saveSiteTextsBatch(values)
        let styleId: string | undefined
        if (answer.css) {
          const route = /html\[data-route="([^"]+)"\]/.exec(answer.css)?.[1]
          styleId = (await publishAiStyle({ request: request || 'תמונה מצורפת', summary: answer.summary, css: answer.css, path: route ?? '/', scope: route ? 'page' : 'site' })).id
        }
        const replacementIds = replacements.length
          ? await addReplacements(replacements.map((r) => ({ find: r.find, replace: r.replace, path: r.page || '*' })))
          : undefined
        undo = { styleId, previous, replacementIds }
        forgetSiteSnapshot()
      }
      setTurns((t) => [...t, { role: 'assistant', text: undo ? `${answer.summary} ✓` : answer.summary, undo }])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הסוכן לא ענה, נסו שוב')
    } finally {
      setBusy('')
    }
  }

  /** Changes the site's real code step by step (search, read, edit), like a developer in a code editor. */
  const changeCode = async (request: string, history: { role: string; text: string }[], screen: string[], sent: Attachment[]) => {
    setBusy('מחפש בקוד של האתר…')
    setWork([])
    const context = { request, history, screen, route: window.location.pathname + window.location.search, attachments: sent.map(({ name, url }) => ({ name, url })) }
    let state: unknown = undefined
    const steps: string[] = []
    for (let round = 0; round < 8; round++) {
      const result = await apiFetch<CodeStep>('/api/admin/code-agent/step', { body: { ...context, state } })
      for (const line of result.activity ?? []) {
        if (steps[steps.length - 1] !== line) steps.push(line)
      }
      setWork([...steps])
      if (result.activity?.length) setBusy(`${result.activity[result.activity.length - 1]}…`)
      if (!result.done) {
        state = result.state
        continue
      }
      setWork([])
      if (!result.committed || !result.sha) {
        setTurns((t) => [...t, { role: 'assistant', text: result.summary ?? 'לא שיניתי כלום', steps }])
        return
      }
      const sha = result.sha
      setTurns((t) => [...t, { role: 'assistant', text: result.summary ?? 'שיניתי את הקוד', steps, undo: { codeSha: sha, previous: {} }, deploy: 'pending' }])
      void followDeploy(sha)
      return
    }
    setWork([])
    throw new Error('השינוי לקח יותר מדי זמן, נסו לחלק אותו לבקשות קטנות')
  }

  const setDeploy = (sha: string, deploy: Turn['deploy'], extra: Partial<Turn> = {}) =>
    setTurns((t) => t.map((x) => (x.undo?.codeSha === sha ? { ...x, deploy, ...extra } : x)))

  /** Waits for the new version to be built; a build that fails never reaches visitors and is undone. */
  const followDeploy = async (sha: string) => {
    const until = Date.now() + 10 * 60_000
    while (Date.now() < until) {
      await wait(10_000)
      const { state } = await apiFetch<{ state: 'pending' | 'success' | 'failure' }>(`/api/admin/code-agent/status?sha=${sha}`).catch(() => ({ state: 'pending' as const }))
      if (state === 'success') return setDeploy(sha, 'success')
      if (state === 'failure') {
        await apiFetch('/api/admin/code-agent/undo', { body: { sha } }).catch(() => undefined)
        return setDeploy(sha, 'failure', { undone: true })
      }
    }
  }

  const undoTurn = async (index: number) => {
    const turn = turns[index]
    if (!turn.undo || turn.undone) return
    setBusy('מבטל…')
    setError('')
    try {
      if (turn.undo.codeSha) await apiFetch('/api/admin/code-agent/undo', { body: { sha: turn.undo.codeSha } })
      if (turn.undo.styleId) await deleteAiStyle(turn.undo.styleId)
      if (turn.undo.replacementIds?.length) await removeReplacements(turn.undo.replacementIds)
      if (Object.keys(turn.undo.previous).length) await saveSiteTextsBatch(turn.undo.previous)
      forgetSiteSnapshot()
      setTurns((t) => t.map((x, i) => (i === index ? { ...x, undone: true } : x)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הביטול נכשל')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="overflow-hidden rounded-sm border border-[#E4DDD4] bg-white" data-site-agent>
      <div ref={list} className="max-h-[420px] min-h-[140px] space-y-2 overflow-y-auto px-4 py-4" data-agent-messages>
        {turns.length === 0 && (
          <div className="text-sm leading-6 text-[#6F6A64]">
            <p>כותבים מה לשנות באתר, והסוכן משנה. למשל:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => setInput(ex)} className="rounded-full border border-[#E8DED2] bg-[#FBF9F6] px-3 py-1 text-xs text-[#5A544E] hover:bg-[#F3EDE5]">
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`max-w-[88%] rounded-lg px-3 py-2 text-sm leading-6 ${t.role === 'admin' ? 'mr-auto bg-[#F1EEEA]' : 'ml-auto border border-[#EFE8DF] bg-white'}`} data-agent-turn={t.role}>
            {t.images && t.images.length > 0 && (
              <div className="mb-1 flex flex-wrap gap-1">
                {t.images.map((src, j) => (
                  <img key={j} src={src} alt="" className="h-16 w-16 rounded object-cover" />
                ))}
              </div>
            )}
            {t.steps && t.steps.length > 0 && (
              <details className="mb-1 text-xs text-[#8A837A]">
                <summary className="cursor-pointer">מה עשיתי בקוד ({t.steps.length} צעדים)</summary>
                <ul className="mt-1 space-y-0.5 font-mono" dir="rtl">
                  {t.steps.map((line, j) => (
                    <li key={j}>• {line}</li>
                  ))}
                </ul>
              </details>
            )}
            <span className={t.undone ? 'text-[#9A938A] line-through' : ''}>{t.text}</span>
            {t.deploy === 'pending' && !t.undone && (
              <div className="mt-1 flex items-center gap-1 text-xs text-[#6F6A64]" data-agent-deploy="pending">
                <Loader2 className="h-3 w-3 animate-spin" /> מעלה את הגרסה החדשה לאתר (בערך דקה-שתיים)…
              </div>
            )}
            {t.deploy === 'success' && !t.undone && (
              <div className="mt-1 flex items-center gap-2 text-xs text-[#4F7A55]" data-agent-deploy="success">
                עלה לאתר ✓
                <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center gap-1 text-[#7F5E40] hover:underline">
                  <RefreshCw className="h-3 w-3" /> רענון כדי לראות
                </button>
              </div>
            )}
            {t.deploy === 'failure' && (
              <div className="mt-1 text-xs text-[#A05A5A]" data-agent-deploy="failure">
                השינוי בקוד לא נבנה כמו שצריך, אז הוא בוטל והאתר נשאר כמו שהיה. נסו לנסח אחרת.
              </div>
            )}
            {t.undo && (
              <div className="mt-1">
                {t.deploy === 'failure' ? null : t.undone ? (
                  <span className="text-xs text-[#9A938A]">בוטל, האתר חזר למצב הקודם</span>
                ) : (
                  <button type="button" disabled={Boolean(busy)} onClick={() => void undoTurn(i)} className="inline-flex items-center gap-1 text-xs text-[#A05A5A] hover:underline disabled:opacity-50">
                    <RotateCcw className="h-3 w-3" /> ביטול השינוי
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="text-sm text-[#6F6A64]">
            {work.length > 0 && (
              <ul className="mb-1 space-y-0.5 font-mono text-xs text-[#8A837A]" data-agent-work>
                {work.slice(-8).map((line, j) => (
                  <li key={j}>✓ {line}</li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> {busy}
            </div>
          </div>
        )}
        {error && <p className="text-sm text-[#A05A5A]">{error}</p>}
      </div>

      <div className="border-t border-[#EFE8DF] bg-[#FDFBF8] px-3 py-3">
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2" data-agent-attachments>
            {attachments.map((a) => (
              <span key={a.id} className="relative">
                <img src={a.dataUrl} alt={a.name} className="h-16 w-16 rounded object-cover" />
                <button
                  type="button"
                  aria-label={`הסרת ${a.name}`}
                  onClick={() => setAttachments((l) => l.filter((x) => x.id !== a.id))}
                  className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#3C3834] text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            data-agent-file
            onChange={(e) => {
              void attach(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <button
            type="button"
            aria-label="צירוף תמונה"
            title="צירוף תמונה"
            disabled={attaching || attachments.length >= MAX_ATTACHMENTS}
            onClick={() => fileInput.current?.click()}
            className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#E4DDD4] bg-white text-[#5A544E] disabled:opacity-40"
          >
            {attaching ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files)
              if (files.some((f) => f.type.startsWith('image/'))) {
                e.preventDefault()
                void attach(files)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            rows={2}
            placeholder="מה לשנות באתר?"
            aria-label="מה לשנות באתר?"
            className="min-h-[48px] flex-1 resize-none rounded-[2px] border border-[#E4DDD4] bg-white px-3 py-2.5 text-[15px] outline-none focus:border-[#7F5E40]"
          />
          <button
            type="button"
            aria-label="שליחה"
            disabled={Boolean(busy) || attaching || (!input.trim() && !attachments.length)}
            onClick={() => void send()}
            className="flex h-12 w-12 shrink-0 items-center justify-center bg-[#7F5E40] text-white disabled:opacity-40"
          >
            <Send className="h-5 w-5 -scale-x-100" />
          </button>
        </div>
      </div>
    </div>
  )
}
