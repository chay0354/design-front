import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Copy, FileText, Film, Loader2, Paperclip, RefreshCw, RotateCcw, Send, Trash2, X } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { useData } from '../../contexts/DataContext'
import { deleteAiStyle, publishAiStyle, publishedCss, useAiStyles } from '../../data/aiStyles'
import { getSiteTexts, saveSiteTextsBatch, useSiteTexts } from '../../data/siteTexts'
import { forgetSiteSnapshot, snapshotAdmin, snapshotSite } from '../../utils/siteSnapshot'
import { addReplacements, removeReplacements } from '../../data/textReplacements'
import { compressPhoto } from '../RoomVisualizer'
import { readFooterConfig } from '../Footer'
import { MAX_UPLOAD_MB, addMedia, mediaKindOf, removeMedia, uploadErrorMessage, uploadSiteFile, useSiteMedia, type MediaKind } from '../../data/siteMedia'
import { addNote, removeNote, useSiteNotes } from '../../data/siteNotes'

/**
 * The site agent, as simple as it gets: one box. She writes what to change anywhere on the site
 * (a text, a picture, a color, a size…), may attach pictures, and the change is made at once.
 * Every change has an undo button.
 */

interface Attachment {
  id: string
  name: string
  url: string
  kind: MediaKind
  /** A small copy for the AI to look at (pictures only). */
  dataUrl?: string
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
  files?: { name: string; kind: MediaKind; url: string }[]
  undo?: Undo
  undone?: boolean
  /** What the code agent did (searched, read, edited). */
  steps?: string[]
  /** Code changes: being published, published, or failed (and undone). */
  /**
   * Code changes: 'checking' (a test build on a separate branch, the live site untouched), 'pending'
   * (passed, now going live), 'success' (live), 'failure' (did not build — the live site never changed).
   */
  deploy?: 'checking' | 'pending' | 'success' | 'failure'
  /** The tested change (before it went live). */
  testSha?: string
  /** What is needed to let the agent try once more, with the build's errors, if the test build fails. */
  codeRequest?: { request: string; screen: string[]; attachments: { name: string; url: string; kind: MediaKind }[]; attempt: number }
}
interface Answer {
  note?: { title: string }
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

/** Pictures straight from a camera (thousands of pixels, several MB) would make the site slow: shrink them first. */
const MAX_SIDE = 2560
async function siteReadyImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size <= 2.5 * 1024 * 1024) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.86))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, type === 'image/png' ? '.png' : '.jpg'), { type })
  } catch {
    return file
  }
}

const MAX_ATTACHMENTS = 4
const EXAMPLES = ['תשני את הכותרת בעמוד הבית ל"חדר שגדל איתם"', 'הכפתורים באתר בצבע ירוק מרווה', 'תחליפי את התמונה בעמוד אודות לתמונה ששלחתי', 'תוסיפי את הסרטון שהעליתי לעמוד הבית מתחת לכותרת']
const ACCEPT = 'image/*,video/*,application/pdf'
const KIND_LABEL: Record<MediaKind, string> = { image: 'תמונה', video: 'סרטון', file: 'קובץ' }

/**
 * The conversation lives outside the component (and in sessionStorage), so it survives the admin
 * panel re-rendering, switching tabs or a page refresh, and a change that is still being published
 * keeps reporting its progress.
 */
type Setter<T> = T | ((prev: T) => T)
const STORE_KEY = 'pd-site-agent-chat'
const store = (() => {
  let state: { turns: Turn[]; busy: string; error: string; work: string[]; input: string } = { turns: [], busy: '', error: '', work: [], input: '' }
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null')
    if (saved && Array.isArray(saved.turns)) state = { ...state, turns: saved.turns, input: typeof saved.input === 'string' ? saved.input : '' }
  } catch {
    // no saved conversation
  }
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    subscribe: (fn: () => void) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    set<K extends keyof typeof state>(key: K, value: Setter<(typeof state)[K]>) {
      const next = typeof value === 'function' ? (value as (p: (typeof state)[K]) => (typeof state)[K])(state[key]) : value
      if (next === state[key]) return
      state = { ...state, [key]: next }
      if (key === 'turns' || key === 'input') {
        try {
          // Pictures are kept small in the chat; drop them if storage is full.
          sessionStorage.setItem(STORE_KEY, JSON.stringify({ turns: state.turns.slice(-40), input: state.input }))
        } catch {
          try {
            sessionStorage.setItem(STORE_KEY, JSON.stringify({ turns: state.turns.slice(-40).map((t) => ({ ...t, images: undefined })), input: state.input }))
          } catch {
            // storage unavailable
          }
        }
      }
      listeners.forEach((fn) => fn())
    },
  }
})()
/** Code changes whose publishing is being followed (once each, also after a remount). */
const following = new Set<string>()
function useAgentState() {
  return useSyncExternalStore(store.subscribe, store.get)
}

export function SiteAgentChat() {
  const { uploadImage } = useData()
  const { saved } = useSiteTexts()
  const changes = useAiStyles()
  const library = useSiteMedia()
  const notes = useSiteNotes()
  const { turns, busy, error, work, input } = useAgentState()
  const setTurns = (v: Setter<Turn[]>) => store.set('turns', v)
  const setBusy = (v: string) => store.set('busy', v)
  const setError = (v: string) => store.set('error', v)
  const setWork = (v: string[]) => store.set('work', v)
  const setInput = (v: string) => store.set('input', v)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attaching, setAttaching] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight)
  }, [turns, busy])

  const attach = async (files: File[]) => {
    const chosen = files.filter((f) => mediaKindOf(f) !== null).slice(0, MAX_ATTACHMENTS - attachments.length)
    if (!chosen.length) {
      if (files.length) setError('אפשר להעלות תמונות, סרטונים (MP4, MOV, WebM) או PDF')
      return
    }
    const tooBig = chosen.find((f) => f.size > MAX_UPLOAD_MB * 1024 * 1024)
    if (tooBig) {
      setError(`"${tooBig.name}" גדול מדי (${Math.round(tooBig.size / 1024 / 1024)}MB). אפשר עד ${MAX_UPLOAD_MB}MB לקובץ, כדאי לכווץ את הסרטון ולנסות שוב`)
      return
    }
    setAttaching(true)
    setError('')
    try {
      const added: Attachment[] = []
      for (const original of chosen) {
        const kind = mediaKindOf(original) ?? 'file'
        const file = kind === 'image' ? await siteReadyImage(original) : original
        // Pictures: a small copy for the AI to look at, and the full picture so it can go on the site.
        const [dataUrl, url] = await Promise.all([kind === 'image' ? compressPhoto(file) : Promise.resolve(undefined), kind === 'image' ? uploadImage(file, 'site-media') : uploadSiteFile(file, kind, setProgress)])
        added.push({ id: Math.random().toString(36).slice(2, 9), name: file.name, url, kind, dataUrl })
      }
      setAttachments((l) => [...l, ...added].slice(0, MAX_ATTACHMENTS))
      // Kept in the uploaded files library, for later requests too.
      await addMedia(added.map((a, i) => ({ name: a.name, url: a.url, kind: a.kind, size: chosen[i].size }))).catch(() => undefined)
    } catch (err) {
      setError(uploadErrorMessage(err))
    } finally {
      setAttaching(false)
      setProgress(null)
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
    setTurns((t) => [
      ...t,
      { role: 'admin', text: request, images: sent.flatMap((a) => (a.dataUrl ? [a.dataUrl] : [])), files: sent.filter((a) => a.kind !== 'image').map(({ name, kind, url }) => ({ name, kind, url })) },
    ])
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
          attachments: sent.map(({ name, url, dataUrl, kind }) => ({ name, url, dataUrl, kind })),
          media: library.map(({ name, url, kind, createdAt }) => ({ name, url, kind, createdAt })),
          notes: notes.map(({ title }) => ({ title })),
        },
      })
      if (answer.note) {
        // Material to keep for later (a brief, part N of M): saved as it is, outside the code.
        await addNote(answer.note.title, request)
        setTurns((t) => [...t, { role: 'assistant', text: `${answer.summary} ✓` }])
        return
      }
      if (answer.needsCode) {
        await changeCode(request, history, pages.find((p) => p.path === '/admin')?.visible ?? [], sent.map(({ name, url, kind }) => ({ name, url, kind })))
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
          styleId = (await publishAiStyle({ request: request || 'קובץ מצורף', summary: answer.summary, css: answer.css, path: route ?? '/', scope: route ? 'page' : 'site' })).id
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
  const changeCode = async (
    request: string,
    history: { role: string; text: string }[],
    screen: string[],
    sent: { name: string; url: string; kind: MediaKind }[],
    buildErrors: string[] = [],
    attempt = 1,
  ) => {
    setBusy(attempt > 1 ? 'מתקן את השינוי לפי שגיאות הבנייה…' : 'מחפש בקוד של האתר…')
    setWork([])
    const context = {
      request,
      history,
      screen,
      route: window.location.pathname + window.location.search,
      attachments: sent,
      media: library.map(({ name, url, kind, createdAt }) => ({ name, url, kind, createdAt })),
      notes: notes.map(({ title, text }) => ({ title, text })),
      buildErrors,
    }
    let state: unknown = undefined
    const steps: string[] = []
    try {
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
        if (!result.committed || !result.sha) {
          setTurns((t) => [...t, { role: 'assistant', text: result.summary ?? 'לא שיניתי כלום', steps }])
          return
        }
        const sha = result.sha
        setTurns((t) => [
          ...t,
          {
            role: 'assistant',
            text: result.summary ?? 'שיניתי את הקוד',
            steps,
            undo: { previous: {} },
            deploy: 'checking',
            testSha: sha,
            codeRequest: { request, screen, attachments: sent, attempt },
          },
        ])
        void followDeploy(sha)
        return
      }
      throw new Error('השינוי לקח יותר מדי זמן, נסו לחלק אותו לבקשות קטנות')
    } finally {
      setWork([])
    }
  }

  const updateTurn = (match: (t: Turn) => boolean, extra: Partial<Turn>) => setTurns((t) => t.map((x) => (match(x) ? { ...x, ...extra } : x)))
  const status = (sha: string) =>
    apiFetch<{ state: 'pending' | 'success' | 'failure'; errors?: string[] }>(`/api/admin/code-agent/status?sha=${sha}`).catch(() => ({ state: 'pending' as const, errors: undefined }))

  /**
   * Follows a code change: first its test build (the live site untouched); only if it built does it go
   * live. If the test build fails the agent tries once more with the build's errors.
   */
  const followDeploy = async (testSha: string) => {
    if (following.has(testSha)) return
    following.add(testSha)
    const isThis = (t: Turn) => t.testSha === testSha
    const until = Date.now() + 15 * 60_000
    while (Date.now() < until) {
      const turn = store.get().turns.find(isThis)
      if (!turn || turn.undone) return
      if (turn.deploy === 'checking') {
        await wait(10_000)
        if (store.get().turns.find(isThis)?.undone) return
        const result = await status(testSha)
        if (result.state === 'pending') continue
        if (result.state === 'failure') {
          await apiFetch('/api/admin/code-agent/discard', { body: { sha: testSha } }).catch(() => undefined)
          updateTurn(isThis, { deploy: 'failure' })
          const again = turn.codeRequest
          if (again && again.attempt < 2) {
            const history = store.get().turns.map(({ role, text }) => ({ role, text }))
            const errors = result.errors?.length ? result.errors : ['The build failed (no details). Re-check every changed file: syntax, imports, types, names declared but never used.']
            await changeCode(again.request, history, again.screen, again.attachments, errors, again.attempt + 1).catch((err) => setError(err instanceof Error ? err.message : 'הניסיון השני נכשל'))
            setBusy('')
          }
          return
        }
        try {
          const live = await apiFetch<{ sha: string }>('/api/admin/code-agent/publish', { body: { sha: testSha } })
          updateTurn(isThis, { deploy: 'pending', undo: { codeSha: live.sha, previous: {} } })
        } catch (err) {
          updateTurn(isThis, { deploy: 'failure' })
          setError(err instanceof Error ? err.message : 'העלאת השינוי לאתר נכשלה')
          return
        }
        continue
      }
      if (turn.deploy === 'pending' && turn.undo?.codeSha) {
        await wait(10_000)
        const live = turn.undo.codeSha
        const result = await status(live)
        if (result.state === 'success') return updateTurn(isThis, { deploy: 'success' })
        if (result.state === 'failure') {
          // Built as a test but not live (rare): put the live site back as it was.
          await apiFetch('/api/admin/code-agent/undo', { body: { sha: live } }).catch(() => undefined)
          return updateTurn(isThis, { deploy: 'failure', undone: true })
        }
        continue
      }
      return
    }
  }

  // After a refresh: keep following changes that were still being published.
  useEffect(() => {
    for (const t of store.get().turns) if ((t.deploy === 'checking' || t.deploy === 'pending') && !t.undone && t.testSha) void followDeploy(t.testSha)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const undoTurn = async (index: number) => {
    const turn = turns[index]
    if (!turn.undo || turn.undone) return
    setBusy('מבטל…')
    setError('')
    try {
      // Not live yet: the tested change is simply dropped. Live: the files are put back.
      if (turn.deploy === 'checking' && turn.testSha) await apiFetch('/api/admin/code-agent/discard', { body: { sha: turn.testSha } })
      else if (turn.undo.codeSha) await apiFetch('/api/admin/code-agent/undo', { body: { sha: turn.undo.codeSha } })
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
        {turns.length > 0 && !busy && (
          <div className="flex justify-end">
            <button type="button" onClick={() => setTurns([])} className="text-xs text-[#8A837A] hover:underline">
              שיחה חדשה
            </button>
          </div>
        )}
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
            {t.files && t.files.length > 0 && (
              <div className="mb-1 flex flex-wrap gap-1">
                {t.files.map((f, j) =>
                  f.kind === 'video' ? (
                    <video key={j} src={f.url} muted playsInline preload="metadata" className="h-16 w-24 rounded bg-black object-cover" />
                  ) : (
                    <span key={j} className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-xs">
                      <FileText className="h-3 w-3" /> {f.name}
                    </span>
                  ),
                )}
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
            {t.deploy === 'checking' && !t.undone && (
              <div className="mt-1 flex items-center gap-1 text-xs text-[#6F6A64]" data-agent-deploy="checking">
                <Loader2 className="h-3 w-3 animate-spin" /> בודק שהשינוי נבנה תקין לפני שהוא עולה לאתר (1-2 דקות)…
              </div>
            )}
            {t.deploy === 'pending' && !t.undone && (
              <div className="mt-1 flex items-center gap-1 text-xs text-[#6F6A64]" data-agent-deploy="pending">
                <Loader2 className="h-3 w-3 animate-spin" /> עבר את הבדיקה, מעלה לאתר (עוד 1-2 דקות)…
              </div>
            )}
            {t.deploy === 'success' && !t.undone && (
              <div className="mt-1 flex items-center gap-2 text-xs text-[#4F7A55]" data-agent-deploy="success">
                עלה לאתר ✓
                <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center gap-1 rounded-full bg-[#7F5E40] px-3 py-1 text-white">
                  <RefreshCw className="h-3 w-3" /> לרענן את העמוד ולראות את השינוי
                </button>
              </div>
            )}
            {t.deploy === 'failure' && (
              <div className="mt-1 text-xs text-[#A05A5A]" data-agent-deploy="failure">
                {t.codeRequest && t.codeRequest.attempt < 2
                  ? 'השינוי לא עבר את הבדיקה, אז הוא לא עלה לאתר. הסוכן מנסה לתקן…'
                  : 'השינוי לא עבר את הבדיקה, אז הוא לא עלה לאתר והאתר נשאר כמו שהיה. נסו לנסח אחרת או לחלק לבקשות קטנות.'}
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
              <span key={a.id} className="relative" data-agent-attachment={a.kind}>
                {a.kind === 'image' ? (
                  <img src={a.dataUrl} alt={a.name} className="h-16 w-16 rounded object-cover" />
                ) : a.kind === 'video' ? (
                  <span className="relative block h-16 w-24 overflow-hidden rounded bg-black">
                    <video src={a.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    <Film className="absolute right-1 bottom-1 h-4 w-4 text-white" />
                  </span>
                ) : (
                  <span className="flex h-16 max-w-[140px] items-center gap-1 rounded border border-[#E4DDD4] bg-white px-2 text-xs">
                    <FileText className="h-4 w-4 shrink-0" /> <span className="truncate">{a.name}</span>
                  </span>
                )}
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
        {attaching && (
          <p className="mb-2 text-sm text-[#5A544E]" data-agent-upload-progress role="status">
            {progress === null ? 'מעלה את הקובץ…' : `מעלה סרטון… ${progress}% (אפשר להשאיר את המסך פתוח עד הסוף)`}
          </p>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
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
            aria-label="העלאת קובץ"
            title="העלאת תמונה, סרטון או PDF"
            disabled={attaching || attachments.length >= MAX_ATTACHMENTS}
            onClick={() => fileInput.current?.click()}
            className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#E4DDD4] bg-white text-[#5A544E] disabled:opacity-40"
          >
            {attaching ? <Loader2 className="h-5 w-5 animate-spin" /> : <Paperclip className="h-5 w-5" />}
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files)
              if (files.length) {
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

      {notes.length > 0 && (
        <details className="border-t border-[#EFE8DF] px-4 py-3 text-sm" data-agent-notes>
          <summary className="cursor-pointer text-[#5A544E]">בריפים והערות ששמרת לסוכן ({notes.length})</summary>
          <p className="mt-1 text-xs text-[#8A837A]">כשתכתבי לסוכן "תתחיל" או "בצע לפי הבריף", הוא יעבוד לפיהם.</p>
          <ul className="mt-2 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className="flex items-start gap-3">
                <details className="min-w-0 flex-1">
                  <summary className="cursor-pointer truncate">{n.title}</summary>
                  <p className="mt-1 max-h-48 overflow-y-auto text-xs leading-5 whitespace-pre-wrap text-[#6F6A64]">{n.text}</p>
                </details>
                <button
                  type="button"
                  aria-label={`מחיקת ${n.title}`}
                  title="מחיקה"
                  onClick={() => {
                    if (confirm(`למחוק את "${n.title}"?`)) void removeNote(n.id)
                  }}
                  className="text-[#A05A5A]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {library.length > 0 && (
        <details className="border-t border-[#EFE8DF] px-4 py-3 text-sm" data-agent-library>
          <summary className="cursor-pointer text-[#5A544E]">הקבצים שהועלו ({library.length})</summary>
          <ul className="mt-2 space-y-2">
            {[...library].reverse().map((m) => (
              <li key={m.id} className="flex items-center gap-3">
                {m.kind === 'image' ? (
                  <img src={m.url} alt="" className="h-10 w-10 rounded object-cover" />
                ) : m.kind === 'video' ? (
                  <video src={m.url} muted playsInline preload="metadata" className="h-10 w-16 rounded bg-black object-cover" />
                ) : (
                  <FileText className="h-6 w-6 text-[#8A837A]" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {KIND_LABEL[m.kind]}: {m.name}
                </span>
                <button type="button" onClick={() => setInput(`תוסיפי את ה${KIND_LABEL[m.kind]} "${m.name}" ל`)} className="text-xs text-[#7F5E40] hover:underline">
                  לשים באתר
                </button>
                <button type="button" aria-label={`העתקת קישור ל-${m.name}`} title="העתקת קישור" onClick={() => void navigator.clipboard?.writeText(m.url)} className="text-[#8A837A]">
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`הסרת ${m.name} מהרשימה`}
                  title="הסרה מהרשימה"
                  onClick={() => {
                    if (confirm('להסיר את הקובץ מהרשימה? אם הוא כבר מופיע באתר, הוא יישאר שם.')) void removeMedia(m.id)
                  }}
                  className="text-[#A05A5A]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
