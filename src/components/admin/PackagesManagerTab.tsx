import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { MediaView } from '../../utils/media'
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  ImageOff,
  Link2Off,
  Loader2,
  Play,
  RefreshCw,
  Route,
  Send,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { useData } from '../../contexts/DataContext'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, getAgeGroupIdForAge, getQuestionnaireThemesForChild, type CatalogGender } from '../../data/packageCatalog'
import { WALL_LABEL, type WallType } from '../../data/themeProducts'
import { filterColorScalesForChild } from '../../data/themeColorScales'
import {
  THIN_BELOW,
  buildPackagesOverview,
  overviewForAgent,
  type Health,
  type LinkProblem,
  type Purchase,
  type ThemeInfo,
  type VersionInfo,
} from '../../utils/packagesOverview'
import { applyAgentAction, type AgentAction } from '../../utils/packagesActions'
import { cardClass, inputClass, primaryButton, secondaryButton } from './shared'

type Turn = { role: 'admin' | 'assistant'; text: string; actions?: AgentAction[] }
type ActionState = { status: 'idle' | 'running' | 'done' | 'error' | 'skipped'; message?: string }

const HEALTH: Record<Health, { label: string; dot: string; cell: string; ring: string }> = {
  ok: { label: 'מלאה', dot: 'bg-[#6E9B6A]', cell: 'bg-[#EEF5EC] text-[#3F6B3B] border-[#CFE3CB]', ring: 'border-[#BFD8BA]' },
  thin: { label: `דלילה (פחות מ-${THIN_BELOW})`, dot: 'bg-[#D7A44A]', cell: 'bg-[#FBF3E3] text-[#8A6420] border-[#EED9AE]', ring: 'border-[#E9CF98]' },
  empty: { label: 'ריקה', dot: 'bg-[#C46A5A]', cell: 'bg-[#FBEDEA] text-[#9A4334] border-[#EFC9C1]', ring: 'border-[#E6B4AA]' },
}
const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }

const SUGGESTIONS = [
  'מה המצב של כל החבילות? מה הכי דחוף לתקן?',
  'אילו חבילות שמוצעות בשאלון ריקות או דלילות?',
  'מי קנה איזו חבילה?',
  'אילו קישורים שבורים יש בחבילות שכבר נקנו?',
  'איזו חבילה מקבלת בת 4 שבוחרת חד קרן ורוד עם קיר בצביעה?',
]

/** Renders the agent's short markdown: lines, "- " bullets and **bold**. */
function AgentText({ text }: { text: string }) {
  return (
    <div className="space-y-1 text-sm leading-6 text-[#3C3834]">
      {text.split('\n').map((line, i) => {
        const bullet = /^\s*[-•]\s+/.test(line)
        const body = line.replace(/^\s*[-•]\s+/, '')
        const parts = body.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
          /^\*\*[^*]+\*\*$/.test(part) ? <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong> : <Fragment key={j}>{part}</Fragment>,
        )
        if (!body.trim()) return <div key={i} className="h-1" />
        return bullet ? (
          <div key={i} className="flex gap-2 pr-1">
            <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-[#9C7458]" />
            <span>{parts}</span>
          </div>
        ) : (
          <p key={i}>{parts}</p>
        )
      })}
    </div>
  )
}

export function PackagesManagerTab() {
  const data = useData()
  const { colorScales, getPackageById, getPackageContent, getThemeProducts, saveThemeProducts, renameTheme, reload, ageSharedItems, findMatchingPackages } = data
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [linkProblems, setLinkProblems] = useState<LinkProblem[]>([])
  const [contextError, setContextError] = useState('')
  const [contextLoading, setContextLoading] = useState(true)

  const loadContext = async () => {
    setContextLoading(true)
    setContextError('')
    try {
      const result = await apiFetch<{ purchases: Purchase[]; linkProblems: LinkProblem[] }>('/api/admin/packages/overview')
      setPurchases(result.purchases)
      setLinkProblems(result.linkProblems)
    } catch (err) {
      setContextError(err instanceof Error ? err.message : 'לא הצלחנו לטעון רכישות וקישורים')
    } finally {
      setContextLoading(false)
    }
  }
  useEffect(() => {
    void loadContext()
  }, [])

  const overview = useMemo(
    () => buildPackagesOverview({ colorScales, getPackageById, getPackageContent, getThemeProducts, purchases, linkProblems }),
    [colorScales, getPackageById, getPackageContent, getThemeProducts, purchases, linkProblems],
  )

  // --- the agent ---
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')
  const [actionStates, setActionStates] = useState<Record<string, ActionState>>({})
  const chatEnd = useRef<HTMLDivElement>(null)
  useEffect(() => {
    chatEnd.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })
  }, [turns, asking])

  const ask = async (text: string) => {
    const message = text.trim()
    if (!message || asking) return
    setAskError('')
    setInput('')
    const history = turns.map((t) => ({ role: t.role, text: t.text }))
    setTurns((prev) => [...prev, { role: 'admin', text: message }])
    setAsking(true)
    try {
      const catalog = overviewForAgent(overview, colorScales, ageSharedItems as never)
      const result = await apiFetch<{ answer: string; actions: AgentAction[] }>('/api/admin/packages/agent', { body: { message, history, catalog } })
      setTurns((prev) => [...prev, { role: 'assistant', text: result.answer, actions: result.actions }])
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'הסוכן לא ענה, נסו שוב')
      setTurns((prev) => prev.slice(0, -1))
      setInput(message)
    } finally {
      setAsking(false)
    }
  }

  const runAction = async (key: string, action: AgentAction) => {
    setActionStates((prev) => ({ ...prev, [key]: { status: 'running' } }))
    try {
      const message = await applyAgentAction(action, {
        getThemeProducts,
        saveThemeProducts,
        renameTheme,
        reload,
        colorScaleIds: colorScales.map((s) => s.id),
      })
      setActionStates((prev) => ({ ...prev, [key]: { status: 'done', message } }))
      if (action.type === 'check_links') void loadContext()
    } catch (err) {
      setActionStates((prev) => ({ ...prev, [key]: { status: 'error', message: err instanceof Error ? err.message : 'נכשל' } }))
    }
  }
  const runAll = async (turnIndex: number, actions: AgentAction[]) => {
    for (const [i, action] of actions.entries()) {
      const key = `${turnIndex}:${i}`
      const state = actionStates[key]?.status
      if (state === 'done' || state === 'skipped' || action.type === 'open_preview') continue
      // eslint-disable-next-line no-await-in-loop
      await runAction(key, action)
    }
  }

  // --- the flowchart ---
  const [genderFilter, setGenderFilter] = useState<CatalogGender | 'all'>('all')
  const [problemsOnly, setProblemsOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [openThemes, setOpenThemes] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<{ theme: ThemeInfo; version: VersionInfo } | null>(null)
  const [highlight, setHighlight] = useState<string>('')

  const toggleTheme = (key: string) =>
    setOpenThemes((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const visibleThemes = (gender: CatalogGender, ageId: string) =>
    overview.themes.filter(
      (t) =>
        t.gender === gender &&
        t.ageId === ageId &&
        (!problemsOnly || t.health !== 'ok' || t.brokenLinks > 0) &&
        (!search.trim() || t.theme.name.includes(search.trim()) || (t.theme.aliases ?? []).some((a) => a.includes(search.trim()))),
    )

  // --- route check: which package does a family get ---
  const [routeGender, setRouteGender] = useState<CatalogGender>('girl')
  const [routeAge, setRouteAge] = useState(4)
  const routeThemes = getQuestionnaireThemesForChild(routeGender, routeAge)
  const [routeTheme, setRouteTheme] = useState('')
  const themeName = routeThemes.some((t) => t.name === routeTheme) ? routeTheme : routeThemes[0]?.name ?? ''
  const routeScales = themeName ? filterColorScalesForChild(colorScales, routeGender, routeAge, themeName) : []
  const [routeScale, setRouteScale] = useState('')
  const scaleId = routeScales.some((s) => s.id === routeScale) ? routeScale : routeScales[0]?.id ?? ''
  const [routeWall, setRouteWall] = useState<WallType>('paint')
  const routeResult = useMemo(() => {
    const scale = colorScales.find((s) => s.id === scaleId)
    if (!themeName || !scale) return null
    const pkg = findMatchingPackages(routeGender, routeAge, themeName, scale.questionnaireKeywords[0] ?? scale.name)[0]
    if (!pkg) return null
    const theme = overview.themes.find((t) => t.gender === routeGender && t.ageId === getAgeGroupIdForAge(routeAge) && t.theme.name === themeName)
    const version = theme?.versions.find((v) => v.scaleId === scaleId && v.wall === routeWall)
    return { pkg, theme, version }
  }, [colorScales, scaleId, themeName, findMatchingPackages, routeGender, routeAge, overview, routeWall])

  const showRoute = () => {
    if (!routeResult?.theme || !routeResult.version) return
    const t = routeResult.theme
    setGenderFilter('all')
    setProblemsOnly(false)
    setSearch('')
    setOpenThemes((prev) => new Set(prev).add(t.key))
    const cellKey = `${t.key}|${routeResult.version.scaleId}|${routeResult.version.wall}`
    setHighlight(cellKey)
    setSelected({ theme: t, version: routeResult.version })
    setTimeout(() => document.querySelector(`[data-cell="${CSS.escape(cellKey)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
  }

  const { totals } = overview
  // Each number counts a different thing, so each group says what it counts.
  const groups: { title: string; note: string; stats: { label: string; value: number; tone?: string; note: string }[] }[] = [
    {
      title: 'מה השאלון מציע',
      note: `${totals.offered} נושאים שמוצגים בשאלון. כל נושא נספר כאן פעם לכל צבע ולכל סוג קיר, ולכן יוצאות ${totals.versions} גרסאות. נושא מוסתר לא נספר.`,
      stats: [
        { label: 'נושאים בשאלון', value: totals.offered, note: 'נושא, מגדר וגיל' },
        { label: 'גרסאות חבילה', value: totals.versions, note: 'נושא × צבע × סוג קיר' },
        { label: 'מוכנות ללקוח', value: totals.ready, tone: 'text-[#3F6B3B]', note: `מלאה, עם הדמיה ובלי קישור שבור, מתוך ${totals.versions}` },
      ],
    },
    {
      title: 'כמה מוצרים יש בגרסה',
      note: 'שלוש הקבוצות יחד הן כל הגרסאות. כאן נספרים מוצרים בלבד: גרסה מלאה יכולה עדיין להיות בלי הדמיה.',
      stats: [
        { label: 'מלאות', value: totals.ok, tone: 'text-[#3F6B3B]', note: `${THIN_BELOW} מוצרים ומעלה` },
        { label: 'דלילות', value: totals.thin, tone: 'text-[#8A6420]', note: `1 עד ${THIN_BELOW - 1} מוצרים` },
        { label: 'ריקות', value: totals.empty, tone: 'text-[#9A4334]', note: 'אין אף מוצר' },
      ],
    },
    {
      title: 'מה דורש טיפול',
      note: 'גרסה אחת יכולה להופיע בכמה מהמספרים האלה.',
      stats: [
        { label: 'בלי הדמיה', value: totals.noImage, note: 'גרסאות בלי תמונה ראשית' },
        { label: 'קישורים שבורים', value: totals.brokenLinks, tone: totals.brokenLinks ? 'text-[#9A4334]' : '', note: 'קישורים שונים, לא גרסאות' },
        { label: 'רכישות פעילות', value: totals.purchases, note: 'חבילות שנקנו ולא הועברו לארכיון' },
      ],
    },
  ]

  return (
    <div className="space-y-5" data-packages-manager>
      <header>
        <h3 className="text-2xl font-light text-[#3C3834]">ניהול חבילות</h3>
        <p className="mt-1 text-sm leading-6 text-[#6B6B6B]">
          כל החבילות במקום אחד: סוכן AI שעונה על כל שאלה ומבצע שינויים (אחרי אישור שלך), ותרשים של כל המסלולים בשאלון והחבילה שכל משפחה מקבלת.
        </p>
      </header>

      <div className="grid gap-3 lg:grid-cols-3" data-packages-stats>
        {groups.map((g) => (
          <section key={g.title} className="rounded-sm border border-[#E8DED2] bg-white p-4">
            <h4 className="text-sm font-medium text-[#3C3834]">{g.title}</h4>
            <dl className="mt-2 grid grid-cols-3 gap-3">
              {g.stats.map((s) => (
                <div key={s.label} className="flex flex-col">
                  <dt className="order-2 text-xs leading-4 text-[#3C3834]">
                    {s.label}
                    <span className="mt-0.5 block text-[11px] leading-4 text-[#6F6A64]">{s.note}</span>
                  </dt>
                  <dd className={`text-2xl font-light tabular-nums ${s.tone || 'text-[#3C3834]'}`}>{s.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-5 text-[#6F6A64]">{g.note}</p>
          </section>
        ))}
      </div>
      {contextError && <p className="text-sm text-[#A05A5A]">{contextError} — הרכישות והקישורים לא מוצגים.</p>}

      {/* ---------------- the agent ---------------- */}
      <section className={`${cardClass} !p-0`} data-packages-agent>
        <div className="flex items-center justify-between border-b border-[#EFE8DF] px-5 py-3">
          <h4 className="flex items-center gap-2 text-base font-medium text-[#3C3834]">
            <Bot className="h-5 w-5 text-[#7F5E40]" /> סוכן החבילות
          </h4>
          {turns.length > 0 && (
            <button type="button" className="text-xs text-[#6F6A64] underline" onClick={() => (setTurns([]), setActionStates({}))}>
              שיחה חדשה
            </button>
          )}
        </div>
        <div className="max-h-[60vh] min-h-[180px] space-y-4 overflow-y-auto px-5 py-4">
          {turns.length === 0 && (
            <div>
              <p className="text-sm leading-6 text-[#5A544E]">
                הסוכן מכיר את כל החבילות, המוצרים, הקישורים, הסקלות, מי קנה מה ואיך השאלון בוחר חבילה. אפשר לשאול כל שאלה או לבקש שינוי, למשל "תחליף את הקישור
                של השטיח בכל החבילות" או "תעתיק את המוצרים של דינוזאורים לחלל". כל שינוי מוצג לאישור לפני שהוא מתבצע.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-[#E2D6C8] bg-[#FBF8F4] px-3 py-1.5 text-xs text-[#5A4A3C] hover:bg-[#F3ECE3]">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((turn, ti) =>
            turn.role === 'admin' ? (
              <div key={ti} className="flex justify-start">
                <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#6F5B4B] px-4 py-2 text-sm leading-6 whitespace-pre-wrap text-white">{turn.text}</p>
              </div>
            ) : (
              <div key={ti} className="space-y-2" data-agent-answer>
                <div className="rounded-2xl rounded-tl-sm border border-[#EFE8DF] bg-[#FBF9F6] px-4 py-3">
                  <AgentText text={turn.text} />
                </div>
                {turn.actions && turn.actions.length > 0 && (
                  <div className="rounded-sm border border-[#E2D6C8] bg-white p-3" data-agent-actions>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#5A4A3C]">שינויים מוצעים ({turn.actions.length}) — שום דבר לא משתנה עד שתאשרי</p>
                      {turn.actions.filter((a) => a.type !== 'open_preview').length > 1 && (
                        <button type="button" className={`${primaryButton} !px-3 !py-1 text-xs`} onClick={() => void runAll(ti, turn.actions!)}>
                          <Play className="h-3.5 w-3.5" /> אישור וביצוע של הכל
                        </button>
                      )}
                    </div>
                    <ul className="space-y-1.5">
                      {turn.actions.map((action, ai) => {
                        const key = `${ti}:${ai}`
                        const state = actionStates[key] ?? { status: 'idle' }
                        return (
                          <li key={key} className="flex flex-wrap items-center gap-2 rounded-sm bg-[#F9F7F4] px-3 py-2 text-sm" data-agent-action={action.type}>
                            <span className={`min-w-0 flex-1 ${state.status === 'skipped' ? 'text-[#A39A90] line-through' : 'text-[#3C3834]'}`}>{action.label}</span>
                            {state.status === 'done' && (
                              <span className="inline-flex items-center gap-1 text-xs text-[#3F6B3B]">
                                <Check className="h-3.5 w-3.5" /> {state.message}
                              </span>
                            )}
                            {state.status === 'error' && <span className="text-xs text-[#A05A5A]">{state.message}</span>}
                            {state.status === 'running' && <Loader2 className="h-4 w-4 animate-spin text-[#7F5E40]" />}
                            {(state.status === 'idle' || state.status === 'error') && (
                              <>
                                <button type="button" className={`${secondaryButton} !px-2.5 !py-1 text-xs`} onClick={() => void runAction(key, action)}>
                                  {action.type === 'open_preview' ? <ExternalLink className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                                  {action.type === 'open_preview' ? 'פתיחה' : state.status === 'error' ? 'לנסות שוב' : 'אישור'}
                                </button>
                                {action.type !== 'open_preview' && (
                                  <button
                                    type="button"
                                    aria-label="דילוג"
                                    className="text-[#A39A90] hover:text-[#6F6A64]"
                                    onClick={() => setActionStates((prev) => ({ ...prev, [key]: { status: 'skipped' } }))}
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ),
          )}
          {asking && (
            <p className="flex items-center gap-2 text-sm text-[#6F6A64]">
              <Loader2 className="h-4 w-4 animate-spin" /> הסוכן עובר על כל החבילות…
            </p>
          )}
          <div ref={chatEnd} />
        </div>
        {askError && <p className="px-5 pb-2 text-sm text-[#A05A5A]">{askError}</p>}
        <form
          className="flex items-end gap-2 border-t border-[#EFE8DF] px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault()
            void ask(input)
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void ask(input)
              }
            }}
            rows={2}
            placeholder="שאלה או בקשה על החבילות…"
            className={`${inputClass} resize-none`}
            data-agent-input
          />
          <button type="submit" disabled={asking || !input.trim()} className={`${primaryButton} h-10 shrink-0`} aria-label="שליחה">
            {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      </section>

      {/* ---------------- route check ---------------- */}
      <section className={cardClass} data-route-check>
        <h4 className="mb-3 flex items-center gap-2 text-base font-medium text-[#3C3834]">
          <Route className="h-5 w-5 text-[#7F5E40]" /> איזו חבילה משפחה מקבלת?
        </h4>
        <div className="grid gap-2 sm:grid-cols-5">
          <select value={routeGender} onChange={(e) => setRouteGender(e.target.value as CatalogGender)} className={inputClass} aria-label="מגדר העיצוב">
            {CATALOG_GENDERS.map((g) => (
              <option key={g.id} value={g.id}>
                {GENDER_LABEL[g.id]}
              </option>
            ))}
          </select>
          <select value={routeAge} onChange={(e) => setRouteAge(Number(e.target.value))} className={inputClass} aria-label="גיל">
            {Array.from({ length: 11 }, (_, age) => (
              <option key={age} value={age}>
                גיל {age}
              </option>
            ))}
          </select>
          <select value={themeName} onChange={(e) => setRouteTheme(e.target.value)} className={inputClass} aria-label="נושא">
            {routeThemes.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          <select value={scaleId} onChange={(e) => setRouteScale(e.target.value)} className={inputClass} aria-label="סקאלת צבע">
            {routeScales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select value={routeWall} onChange={(e) => setRouteWall(e.target.value as WallType)} className={inputClass} aria-label="סוג קיר">
            <option value="paint">{WALL_LABEL.paint}</option>
            <option value="covering">{WALL_LABEL.covering}</option>
          </select>
        </div>
        {routeResult ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-sm bg-[#F9F7F4] px-3 py-2.5 text-sm" data-route-result>
            {routeResult.version && <span className={`h-2.5 w-2.5 rounded-full ${HEALTH[routeResult.version.health].dot}`} />}
            <span className="text-[#3C3834]">
              <strong className="font-medium">{routeResult.pkg.name}</strong>
              {routeResult.version && (
                <span className="text-[#6F6A64]">
                  {' '}
                  · {routeResult.version.items} מוצרים · {routeResult.version.hasImage ? 'יש הדמיה' : 'אין הדמיה'}
                </span>
              )}
            </span>
            <span dir="ltr" className="text-[11px] text-[#9A938A]">
              {routeResult.pkg.id}
            </span>
            <div className="mr-auto flex gap-2">
              <button type="button" className={`${secondaryButton} !py-1 text-xs`} onClick={showRoute}>
                הצגה בתרשים
              </button>
              <a
                className={`${secondaryButton} !py-1 text-xs`}
                href={`/package/${encodeURIComponent(routeResult.pkg.id)}?preview=1&wall=${routeWall}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-3.5 w-3.5" /> כמו שהלקוח רואה
              </a>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#A05A5A]">לא נמצאה חבילה למסלול הזה.</p>
        )}
      </section>

      {/* ---------------- flowchart ---------------- */}
      <section className={cardClass} data-packages-flow>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h4 className="flex items-center gap-2 text-base font-medium text-[#3C3834]">
            <Sparkles className="h-5 w-5 text-[#7F5E40]" /> תרשים זרימה של כל החבילות
          </h4>
          <div className="flex flex-wrap items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="חיפוש נושא" className={`${inputClass} !w-36 !py-1.5`} />
            <select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value as CatalogGender | 'all')} className={`${inputClass} !w-auto !py-1.5`} aria-label="סינון מגדר">
              <option value="all">כל המגדרים</option>
              {CATALOG_GENDERS.map((g) => (
                <option key={g.id} value={g.id}>
                  {GENDER_LABEL[g.id]}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-sm text-[#4A4A4A]">
              <input type="checkbox" checked={problemsOnly} onChange={(e) => setProblemsOnly(e.target.checked)} /> רק מה שצריך טיפול
            </label>
            <button type="button" className={`${secondaryButton} !py-1.5 text-xs`} onClick={() => setOpenThemes(new Set(overview.themes.map((t) => t.key)))}>
              לפתוח הכל
            </button>
            <button type="button" className={`${secondaryButton} !py-1.5 text-xs`} onClick={() => setOpenThemes(new Set())}>
              לסגור
            </button>
            <button type="button" aria-label="רענון" className={`${secondaryButton} !py-1.5`} onClick={() => void Promise.all([reload(), loadContext()])}>
              {contextLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* the questionnaire steps */}
        <ol className="mb-4 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5A4A3C]" data-flow-steps>
          {['שאלון', 'מגדר העיצוב', 'גיל → קבוצת גיל', 'נושא', 'סקאלת צבע (לפי מילות מפתח)', 'סוג קיר', 'חבילה + רשימת מוצרים'].map((step, i, all) => (
            <Fragment key={step}>
              <li className="rounded-full border border-[#E2D6C8] bg-[#FBF8F4] px-2.5 py-1">{step}</li>
              {i < all.length - 1 && <li className="text-[#C8B6A6]">←</li>}
            </Fragment>
          ))}
        </ol>
        <div className="mb-4 flex flex-wrap gap-3 text-[11px] text-[#6F6A64]">
          {(Object.keys(HEALTH) as Health[]).map((h) => (
            <span key={h} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${HEALTH[h].dot}`} /> {HEALTH[h].label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1">
            <ImageOff className="h-3 w-3" /> אין הדמיה
          </span>
          <span className="inline-flex items-center gap-1">
            <Link2Off className="h-3 w-3" /> קישור שבור
          </span>
          <span className="inline-flex items-center gap-1">
            <ShoppingBag className="h-3 w-3" /> נקנתה
          </span>
        </div>

        <div className="pd-flow" dir="rtl">
          <div className="pd-flow-root">שאלון</div>
          <div className={`pd-flow-genders grid gap-4 ${genderFilter === 'all' ? 'lg:grid-cols-3' : ''}`}>
            {CATALOG_GENDERS.filter((g) => genderFilter === 'all' || g.id === genderFilter).map((g) => (
              <div key={g.id} className="pd-flow-branch" data-flow-gender={g.id}>
                <div className="pd-flow-node pd-flow-gender">{GENDER_LABEL[g.id]}</div>
                <div className="pd-flow-children">
                  {PACKAGE_AGE_GROUPS.map((age) => {
                    const themes = visibleThemes(g.id, age.id)
                    if (themes.length === 0 && (problemsOnly || search)) return null
                    return (
                      <div key={age.id} className="pd-flow-branch">
                        <div className="pd-flow-node pd-flow-age">{age.label}</div>
                        <div className="pd-flow-children">
                          {themes.length === 0 && <p className="pd-flow-leaf text-xs text-[#9A938A]">אין נושאים</p>}
                          {themes.map((t) => {
                            const open = openThemes.has(t.key)
                            const scales = [...new Map(t.versions.map((v) => [v.scaleId, v.scaleName])).entries()]
                            return (
                              <div key={t.key} className="pd-flow-leaf" data-flow-theme={t.key}>
                                <button
                                  type="button"
                                  onClick={() => toggleTheme(t.key)}
                                  className={`flex w-full items-center gap-2 rounded-md border bg-white px-2.5 py-2 text-right ${HEALTH[t.health].ring} ${t.theme.hidden ? 'opacity-60' : ''}`}
                                  aria-expanded={open}
                                >
                                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${HEALTH[t.health].dot}`} />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm text-[#3C3834]">{t.theme.name}</span>
                                    <span className="block text-[10px] text-[#8A8178]">
                                      {t.mainCount} מוצרים ברשימה הראשית{t.saved ? '' : ' · לא נשמרה רשימה'}
                                      {t.theme.hidden ? ' · מוסתר' : ''}
                                    </span>
                                  </span>
                                  {t.brokenLinks > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] text-[#9A4334]">
                                      <Link2Off className="h-3 w-3" />
                                      {t.brokenLinks}
                                    </span>
                                  )}
                                  {t.purchases > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] text-[#5A4A3C]">
                                      <ShoppingBag className="h-3 w-3" />
                                      {t.purchases}
                                    </span>
                                  )}
                                  <ChevronDown className={`h-4 w-4 shrink-0 text-[#9A938A] transition-transform ${open ? 'rotate-180' : ''}`} />
                                </button>
                                {open && (
                                  <div className="mt-1.5 mr-3 border-r-2 border-dashed border-[#E2D6C8] pr-3" data-flow-versions>
                                    <div className="grid grid-cols-[minmax(0,1fr)_repeat(2,minmax(0,1fr))] gap-1 text-[10px]">
                                      <span />
                                      <span className="text-center text-[#8A8178]">צביעה</span>
                                      <span className="text-center text-[#8A8178]">חיפוי</span>
                                      {scales.map(([scaleId, scaleName]) => (
                                        <Fragment key={scaleId}>
                                          <span className="truncate self-center text-[11px] text-[#5A544E]">{scaleName}</span>
                                          {(['paint', 'covering'] as WallType[]).map((wall) => {
                                            const v = t.versions.find((x) => x.scaleId === scaleId && x.wall === wall)!
                                            const cellKey = `${t.key}|${scaleId}|${wall}`
                                            const isSel = selected?.theme.key === t.key && selected.version.scaleId === scaleId && selected.version.wall === wall
                                            return (
                                              <button
                                                key={wall}
                                                type="button"
                                                data-cell={cellKey}
                                                onClick={() => setSelected({ theme: t, version: v })}
                                                title={`${t.theme.name} · ${scaleName} · ${WALL_LABEL[wall]}`}
                                                className={`flex items-center justify-center gap-1 rounded border px-1 py-1.5 ${HEALTH[v.health].cell} ${
                                                  isSel || highlight === cellKey ? 'ring-2 ring-[#6F5B4B] ring-offset-1' : ''
                                                }`}
                                              >
                                                <span className="font-medium">{v.items}</span>
                                                {!v.hasImage && <ImageOff className="h-3 w-3 opacity-70" />}
                                                {v.brokenLinks.length > 0 && <Link2Off className="h-3 w-3" />}
                                                {v.purchases.length > 0 && <ShoppingBag className="h-3 w-3" />}
                                              </button>
                                            )
                                          })}
                                        </Fragment>
                                      ))}
                                    </div>
                                    <button
                                      type="button"
                                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#7F5E40] underline"
                                      onClick={() => void ask(`ספר לי על הנושא ${t.theme.name} (${t.key}) ומה צריך לתקן בו`)}
                                    >
                                      <Bot className="h-3 w-3" /> לשאול את הסוכן על הנושא
                                    </button>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {overview.orphanPurchases.length > 0 && (
          <div className="mt-4 rounded-sm border border-[#EED9AE] bg-[#FBF3E3] px-3 py-2 text-xs text-[#8A6420]">
            <AlertTriangle className="ml-1 inline h-3.5 w-3.5" />
            {overview.orphanPurchases.length} רכישות של חבילות שכבר לא מופיעות במסלולים הנוכחיים:{' '}
            {overview.orphanPurchases.map((p) => `${p.customer || '?'} (${p.packageId})`).join(', ')}
          </div>
        )}
      </section>

      {selected && <VersionPanel selected={selected} onClose={() => setSelected(null)} onAsk={(q) => void ask(q)} />}

      <style>{`
        .pd-flow-root { display:inline-block; margin-bottom:14px; border-radius:999px; background:#6F5B4B; color:#fff; padding:6px 18px; font-size:13px; }
        .pd-flow-genders { position:relative; }
        .pd-flow-node { display:inline-flex; align-items:center; border-radius:6px; padding:5px 12px; font-size:13px; }
        .pd-flow-gender { background:#3C3834; color:#fff; font-weight:500; }
        .pd-flow-age { background:#EFE6DC; color:#4A3B2F; }
        .pd-flow-children { position:relative; margin-right:14px; padding-right:16px; border-right:2px solid #E2D6C8; margin-top:6px; display:flex; flex-direction:column; gap:8px; }
        .pd-flow-children > .pd-flow-branch, .pd-flow-children > .pd-flow-leaf { position:relative; }
        .pd-flow-children > .pd-flow-branch::before, .pd-flow-children > .pd-flow-leaf::before { content:''; position:absolute; right:-16px; top:15px; width:14px; border-top:2px solid #E2D6C8; }
      `}</style>
    </div>
  )
}

function VersionPanel({ selected, onClose, onAsk }: { selected: { theme: ThemeInfo; version: VersionInfo }; onClose: () => void; onAsk: (q: string) => void }) {
  const { getPackageContent } = useData()
  const { theme, version } = selected
  const content = getPackageContent(version.packageId, { wall: version.wall })
  const broken = new Set(version.brokenLinks)
  return (
    <section className={`${cardClass} border-[#C8B6A6]`} data-version-panel>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-base font-medium text-[#3C3834]">
            {theme.theme.name} · {version.scaleName} · {WALL_LABEL[version.wall]}
          </h4>
          <p className="text-xs text-[#6F6A64]">
            <span dir="ltr">{version.packageId}</span> · {version.items} מוצרים · {HEALTH[version.health].label} · {version.hasImage ? 'יש הדמיה' : 'אין הדמיה'}
          </p>
        </div>
        <div className="flex gap-2">
          <a className={`${secondaryButton} !py-1 text-xs`} href={`/package/${encodeURIComponent(version.packageId)}?preview=1&wall=${version.wall}`} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-3.5 w-3.5" /> כמו שהלקוח רואה
          </a>
          <button
            type="button"
            className={`${secondaryButton} !py-1 text-xs`}
            onClick={() => onAsk(`מה חסר או לא תקין בחבילה ${version.packageId} (${theme.key}, ${version.scaleId}, ${version.wall}) ואיך לתקן?`)}
          >
            <Bot className="h-3.5 w-3.5" /> לשאול את הסוכן
          </button>
          <button type="button" aria-label="סגירה" onClick={onClose} className="text-[#9A938A] hover:text-[#3C3834]">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_200px]">
        <div className="min-w-0 space-y-3">
          {(content?.shoppingCategories ?? []).length === 0 && <p className="text-sm text-[#9A4334]">אין מוצרים בחבילה הזו — משפחה שתגיע לכאן תקבל רשימה ריקה.</p>}
          {(content?.shoppingCategories ?? []).map((c) => (
            <div key={c.category}>
              <p className="mb-1 text-xs font-medium text-[#5A4A3C]">
                {c.category} ({c.items.length})
              </p>
              <ul className="divide-y divide-[#F1EBE3] rounded-sm border border-[#F1EBE3]">
                {c.items.map((item, i) => (
                  <li key={`${item.name}-${i}`} className="flex items-center gap-2 px-2 py-1.5 text-sm">
                    {item.image ? <img src={item.image} alt="" className="h-8 w-8 shrink-0 rounded object-contain" loading="lazy" /> : <ImageIcon className="h-8 w-8 shrink-0 p-1.5 text-[#D3C7B9]" />}
                    <span className="min-w-0 flex-1 truncate text-[#3C3834]">{item.name}</span>
                    {item.link ? (
                      <a href={item.link} target="_blank" rel="noopener noreferrer" className={`shrink-0 text-xs underline ${broken.has(item.link.trim()) ? 'text-[#9A4334]' : 'text-[#7F5E40]'}`}>
                        {broken.has(item.link.trim()) ? 'קישור שבור' : 'קישור'}
                      </a>
                    ) : (
                      <span className="shrink-0 text-xs text-[#A39A90]">בלי קישור</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="min-w-0 space-y-3">
          {content?.heroImage ? (
            <MediaView src={content.heroImage} className="w-full rounded-sm object-cover" />
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-sm bg-[#F7F4EF] text-xs text-[#A39A90]">אין הדמיה</div>
          )}
          <div>
            <p className="mb-1 text-xs font-medium text-[#5A4A3C]">מי קנה ({version.purchases.length})</p>
            {version.purchases.length === 0 ? (
              <p className="text-xs text-[#A39A90]">עדיין לא נקנתה</p>
            ) : (
              <ul className="space-y-1 text-xs text-[#4A4A4A]">
                {version.purchases.map((p, i) => (
                  <li key={i}>
                    {p.customer || 'לקוח'} · {p.date}
                    {p.children ? ` · ${p.children}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
