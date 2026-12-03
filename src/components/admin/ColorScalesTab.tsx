import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check, ChevronDown, ChevronUp, ClipboardPaste, Copy, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { useData } from '../../contexts/DataContext'
import { colorScaleDescription, type ColorScale, type ColorSwatch } from '../../data/colorScales'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG, type CatalogGender, type PackageAgeGroupId } from '../../data/packageCatalog'
import {
  THEME_COLOR_SCALE_MAP,
  getThemeColorScaleOverrides,
  setThemeColorScaleOverrides,
  themeCatalogKey,
} from '../../data/themeColorScales'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'
import { HebrewColorPicker } from './HebrewColorPicker'

/**
 * Admin › "סקלות צבעים": create a color scale and choose the themes it is offered
 * in — all on one screen. Each theme × scale is a package on the site.
 */

const ROLE_OPTIONS = ['גוון בסיס — קיר', 'גוון תומך 1', 'גוון תומך 2', 'גוון תומך 3', 'גוון דגש']
const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }
const HEX_RE = /^#[0-9a-f]{6}$/i

interface ThemeRef {
  key: string
  gender: CatalogGender
  ageId: PackageAgeGroupId
  name: string
}

const buildAllThemes = (): ThemeRef[] =>
  CATALOG_GENDERS.flatMap(({ id: gender }) =>
  PACKAGE_AGE_GROUPS.flatMap(({ id: ageId }) =>
    THEME_CATALOG[gender][ageId].map((theme) => ({ key: themeCatalogKey(gender, ageId, theme.id), gender, ageId, name: theme.name })),
  ),
)

const newScaleId = () => `scale-${Date.now().toString(36)}`

const emptyScale = (): ColorScale => ({
  id: '',
  name: '',
  description: '',
  questionnaireKeywords: [],
  colors: [
    { roleLabel: 'גוון בסיס — קיר', name: '', hex: '#EFE6DA' },
    { roleLabel: 'גוון תומך 1', name: '', hex: '#D9C9B6' },
    { roleLabel: 'גוון תומך 2', name: '', hex: '#BFAE9A' },
    { roleLabel: 'גוון דגש', name: '', hex: '#8B7340' },
  ],
})

/**
 * "שמנת חמה #E9D7BE 1234" per line → swatches. The hex is required; the words
 * before it are the name and anything after it is the paint code.
 */
export function parseQuickColors(text: string): ColorSwatch[] {
  const swatches: ColorSwatch[] = []
  for (const line of text.split('\n')) {
    const match = line.match(/#?([0-9a-f]{6})\b/i)
    if (!match) continue
    const name = line.slice(0, match.index).replace(/[-–—:|,]+\s*$/, '').trim()
    const code = line.slice((match.index ?? 0) + match[0].length).replace(/^[\s\-–—:|,]+/, '').trim()
    const index = swatches.length
    swatches.push({
      roleLabel: index === 0 ? 'גוון בסיס — קיר' : `גוון תומך ${index}`,
      name,
      hex: `#${match[1].toUpperCase()}`,
      ...(code ? { code } : {}),
    })
  }
  if (swatches.length > 1) swatches[swatches.length - 1].roleLabel = 'גוון דגש'
  return swatches
}

function Swatches({ colors, size = 'h-3.5 w-3.5' }: { colors: ColorSwatch[]; size?: string }) {
  return (
    <span className="flex gap-1">
      {colors.slice(0, 6).map((color, index) => (
        <span key={index} className={`${size} rounded-full border border-black/10`} style={{ backgroundColor: color.hex }} />
      ))}
    </span>
  )
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={cardClass}>
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4A4A4A] text-sm text-white">{n}</span>
        <div>
          <h3 className="text-base font-medium text-[#3C3834]">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-[#6F6A64]">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

export function ColorScalesTab() {
  const { colorScales, saveColorScale, deleteColorScale, reload, customThemes } = useData()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ALL_THEMES = useMemo(buildAllThemes, [customThemes])
  const [overrides, setOverrides] = useState<Record<string, string[]>>(() => getThemeColorScaleOverrides() as Record<string, string[]>)
  const [draft, setDraft] = useState<ColorScale | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [themeKeys, setThemeKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  // The scale as last saved — to warn before leaving with unsaved changes.
  const [savedJson, setSavedJson] = useState('')
  const dirty = Boolean(draft) && JSON.stringify(draft) !== savedJson
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    apiFetch<{ themeColorScales: Record<string, string[]> | null }>('/api/admin/settings')
      .then((settings) => setOverrides(settings.themeColorScales ?? {}))
      .catch(() => undefined)
  }, [])

  const allIds = useMemo(() => colorScales.map((s) => s.id), [colorScales])
  const scalesOf = (key: string): string[] =>
    overrides[key] ?? THEME_COLOR_SCALE_MAP[key as keyof typeof THEME_COLOR_SCALE_MAP] ?? allIds
  const themesUsing = (scaleId: string) => ALL_THEMES.filter((ref) => scalesOf(ref.key).includes(scaleId))

  const open = (scale: ColorScale | null, fresh = false) => {
    if (dirty && !confirm('יש שינויים בסקלה שלא נשמרו. להמשיך בלי לשמור?')) return
    setMessage('')
    setShowPaste(false)
    setShowAdvanced(false)
    if (!scale) {
      setDraft(null)
      return
    }
    setDraft(structuredClone(scale))
    setSavedJson(fresh ? '' : JSON.stringify(scale))
    setIsNew(fresh)
    setThemeKeys(new Set(fresh ? [] : themesUsing(scale.id).map((ref) => ref.key)))
  }

  const update = (partial: Partial<ColorScale>) => draft && setDraft({ ...draft, ...partial })
  const updateColor = (index: number, partial: Partial<ColorSwatch>) => {
    if (!draft) return
    const colors = [...draft.colors]
    colors[index] = { ...colors[index], ...partial }
    update({ colors })
  }
  const moveColor = (index: number, delta: number) => {
    if (!draft) return
    const colors = [...draft.colors]
    const target = index + delta
    if (target < 0 || target >= colors.length) return
    ;[colors[index], colors[target]] = [colors[target], colors[index]]
    update({ colors })
  }

  const toggleThemes = (keys: string[], on: boolean) => {
    setThemeKeys((current) => {
      const next = new Set(current)
      for (const key of keys) {
        if (on) next.add(key)
        else next.delete(key)
      }
      return next
    })
  }

  const problems = draft
    ? [
        !draft.name.trim() && 'חסר שם לסקלה',
        draft.colors.length === 0 && 'צריך לפחות גוון אחד',
        draft.colors.some((c) => !HEX_RE.test(c.hex)) && 'יש גוון עם קוד צבע לא תקין (צריך להיות כמו #E9D7BE)',
      ].filter((p): p is string => Boolean(p))
    : []

  /** Adds or removes this scale in each theme whose choice changed. */
  const nextOverrides = (scaleId: string, wanted: Set<string>) => {
    const next = { ...overrides }
    const emptied: string[] = []
    for (const ref of ALL_THEMES) {
      const current = scalesOf(ref.key)
      const has = current.includes(scaleId)
      const want = wanted.has(ref.key)
      if (has === want) continue
      const list = want ? [...current, scaleId] : current.filter((id) => id !== scaleId)
      if (list.length === 0) emptied.push(ref.name)
      else next[ref.key] = list
    }
    return { next, emptied }
  }

  const save = async () => {
    if (!draft || problems.length) return
    const scale: ColorScale = {
      ...draft,
      id: draft.id || newScaleId(),
      name: draft.name.trim(),
      colors: draft.colors.map((c) => ({ ...c, hex: c.hex.toUpperCase(), name: c.name.trim() })),
    }
    const { next, emptied } = nextOverrides(scale.id, themeKeys)
    if (emptied.length) {
      alert(`אי אפשר להוריד את הסקלה מ"${emptied.join('", "')}" — זו הסקלה היחידה בנושא. הוסיפו לנושא סקלה אחרת קודם.`)
      return
    }
    // Changing the colors of a scale that published themes already use would change those packages too.
    const original = !isNew ? colorScales.find((c) => c.id === scale.id) : undefined
    const colorsChanged = original && JSON.stringify(original.colors.map((c) => c.hex.toUpperCase())) !== JSON.stringify(scale.colors.map((c) => c.hex))
    const usedBy = original ? themesUsing(original.id).length : 0
    if (colorsChanged && usedBy > 0) {
      const updateAll = confirm(
        `הסקלה "${original!.name}" כבר מוצעת ב-${usedBy} נושאים שפורסמו.\n\n` +
          'אישור — לעדכן את הגוונים גם בחבילות האלה.\n' +
          'ביטול — לשמור כסקלה חדשה, והחבילות הקיימות יישארו בדיוק כמו שהן.',
      )
      if (!updateAll) {
        const copy: ColorScale = { ...scale, id: newScaleId(), name: scale.name === original!.name ? `${scale.name} (חדשה)` : scale.name }
        setSaving(true)
        try {
          await saveColorScale(copy, colorScales.length)
          setDraft(copy)
          setIsNew(false)
          setThemeKeys(new Set())
          setSavedJson(JSON.stringify(copy))
          setMessage('נשמרה כסקלה חדשה ✓ — החבילות הקיימות לא השתנו. אפשר לשייך אותה לנושאים למטה.')
        } catch (err) {
          alert(err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה')
        } finally {
          setSaving(false)
        }
        return
      }
    }
    setSaving(true)
    setMessage('')
    try {
      await saveColorScale(scale, isNew ? colorScales.length : undefined)
      const changed = JSON.stringify(next) !== JSON.stringify(overrides)
      if (changed) {
        await apiFetch('/api/admin/settings', { method: 'PUT', body: { themeColorScales: next } })
        setOverrides(next)
        setThemeColorScaleOverrides(next)
        await reload()
      }
      setDraft(scale)
      setIsNew(false)
      setSavedJson(JSON.stringify(scale))
      setMessage(`נשמר ✓ — הסקלה מוצעת ב-${themeKeys.size} נושאים באתר.`)
    } catch (err) {
      alert(err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!draft || isNew) return
    const used = themesUsing(draft.id)
    const { next, emptied } = nextOverrides(draft.id, new Set())
    if (emptied.length) {
      alert(`אי אפשר למחוק: זו הסקלה היחידה בנושא "${emptied.join('", "')}". הוסיפו לנושא סקלה אחרת קודם.`)
      return
    }
    const warning = used.length ? `\nהיא תוסר מ-${used.length} נושאים, והחבילות בגוון הזה לא יוצעו יותר.` : ''
    if (!confirm(`למחוק את הסקלה "${draft.name}"?${warning}`)) return
    setSaving(true)
    try {
      if (used.length) {
        await apiFetch('/api/admin/settings', { method: 'PUT', body: { themeColorScales: next } })
        setOverrides(next)
        setThemeColorScaleOverrides(next)
      }
      await deleteColorScale(draft.id)
      setDraft(null)
    } catch (err) {
      alert(err instanceof Error ? `המחיקה נכשלה: ${err.message}` : 'המחיקה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  const duplicate = () => {
    if (!draft) return
    const copy = { ...structuredClone(draft), id: '', name: `${draft.name} (עותק)` }
    setDraft(copy)
    setIsNew(true)
    setThemeKeys(new Set())
    setMessage('נוצר עותק — שנו את מה שצריך ושמרו.')
  }

  const applyPaste = () => {
    const parsed = parseQuickColors(pasteText)
    if (!parsed.length) {
      alert('לא נמצאו קודי צבע. כל שורה צריכה לכלול קוד כמו #E9D7BE')
      return
    }
    update({ colors: parsed })
    setPasteText('')
    setShowPaste(false)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-2">
        <button type="button" onClick={() => open(emptyScale(), true)} className={`${primaryButton} w-full justify-center`}>
          <Plus className="h-4 w-4" /> סקלת צבעים חדשה
        </button>
        <p className="px-1 pt-2 text-xs text-[#6F6A64]">הסקלות באתר ({colorScales.length})</p>
        {colorScales.map((scale) => {
          const count = themesUsing(scale.id).length
          const active = draft && !isNew && draft.id === scale.id
          return (
            <button
              key={scale.id}
              type="button"
              onClick={() => open(scale)}
              className={`w-full rounded-sm border px-4 py-3 text-right transition-colors ${
                active ? 'border-[#8B7340] bg-[#F9F7F4]' : 'border-[#E8DED2] bg-white hover:bg-[#F9F7F4]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#3C3834]">{scale.name || 'ללא שם'}</span>
                <Swatches colors={scale.colors} />
              </div>
              <p className={`mt-1 text-[11px] ${count ? 'text-[#6F6A64]' : 'text-[#A05A5A]'}`}>
                {count ? `מוצעת ב-${count} נושאים` : 'לא מוצעת באף נושא'}
              </p>
            </button>
          )
        })}
      </aside>

      <div className="space-y-5">
        {!draft ? (
          <div className="rounded-sm border border-dashed border-[#E8DED2] p-10 text-center text-sm leading-7 text-[#6B6B6B]">
            <p className="text-base text-[#3C3834]">איך מוסיפים סקלת צבעים?</p>
            <p>1. לוחצים "סקלת צבעים חדשה" ונותנים לה שם.</p>
            <p>2. בוחרים את הגוונים (אפשר להדביק רשימת קודים).</p>
            <p>3. מסמנים באילו נושאים להציע אותה — ושומרים.</p>
            <p className="mt-2 text-xs text-[#6F6A64]">או בוחרים סקלה קיימת מהרשימה כדי לערוך אותה.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-light text-[#4A4A4A]">{isNew ? 'סקלת צבעים חדשה' : `עריכת "${draft.name}"`}</h2>
              {!isNew && (
                <button type="button" className={secondaryButton} onClick={duplicate}>
                  <Copy className="h-3.5 w-3.5" /> שכפול לסקלה חדשה
                </button>
              )}
            </div>

            <Step n={1} title="שם ותיאור" hint="השם והתיאור מוצגים ללקוחות בשאלון ובעמוד החבילה.">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>שם הסקלה</label>
                  <input className={inputClass} value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="למשל: סגולים רכים" />
                </div>
                <div>
                  <label className={labelClass}>משפט תיאור קצר</label>
                  <input
                    className={inputClass}
                    value={draft.description ?? ''}
                    onChange={(e) => update({ description: e.target.value })}
                    placeholder={colorScaleDescription(draft) || 'גוונים עדינים שיוצרים חדר רגוע וחלומי'}
                  />
                </div>
              </div>
            </Step>

            <Step n={2} title="הגוונים" hint="בדרך כלל 4–5 גוונים: גוון בסיס לקיר, גוונים תומכים וגוון דגש.">
              <div className="mb-4 flex h-16 overflow-hidden rounded-sm border border-[#E8DED2]">
                {draft.colors.map((color, index) => (
                  <div key={index} className="flex flex-1 items-end p-1.5" style={{ backgroundColor: HEX_RE.test(color.hex) ? color.hex : '#fff' }}>
                    <span className="rounded bg-white/80 px-1.5 text-[10px] text-[#3C3834]">{color.name || color.roleLabel}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {draft.colors.map((color, index) => (
                  <div key={index} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-sm bg-[#F9F7F4] p-2 sm:grid-cols-[auto_7rem_1fr_1fr_6rem_auto]">
                    <HebrewColorPicker value={color.hex} onChange={(hex) => updateColor(index, { hex })} />
                    <input
                      dir="ltr"
                      aria-label="קוד צבע"
                      className={`${inputClass} text-left ${HEX_RE.test(color.hex) ? '' : 'border-[#D9A5A5]'}`}
                      value={color.hex}
                      onChange={(e) => updateColor(index, { hex: e.target.value.trim().startsWith('#') ? e.target.value.trim() : `#${e.target.value.trim()}` })}
                    />
                    <div className="col-span-3 grid grid-cols-2 gap-2 sm:col-span-1 sm:contents">
                      <input className={inputClass} value={color.name} onChange={(e) => updateColor(index, { name: e.target.value })} placeholder="שם הגוון" />
                      <select className={inputClass} value={color.roleLabel} onChange={(e) => updateColor(index, { roleLabel: e.target.value })}>
                        {[...new Set([...ROLE_OPTIONS, color.roleLabel])].map((role) => (
                          <option key={role} value={role}>{role}</option>
                        ))}
                      </select>
                      <input dir="ltr" className={`${inputClass} text-left`} value={color.code ?? ''} onChange={(e) => updateColor(index, { code: e.target.value })} placeholder="קוד טמבור" />
                    </div>
                    <div className="col-start-3 row-start-1 flex items-center gap-1 sm:col-start-auto sm:row-start-auto">
                      <button type="button" aria-label="הזזה למעלה" className="text-[#8C8177] hover:text-[#4A4A4A] disabled:opacity-30" disabled={index === 0} onClick={() => moveColor(index, -1)}>
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button type="button" aria-label="הזזה למטה" className="text-[#8C8177] hover:text-[#4A4A4A] disabled:opacity-30" disabled={index === draft.colors.length - 1} onClick={() => moveColor(index, 1)}>
                        <ChevronDown className="h-4 w-4" />
                      </button>
                      <button type="button" aria-label="מחיקת גוון" className="text-[#8C8177] hover:text-[#A05A5A]" onClick={() => update({ colors: draft.colors.filter((_, i) => i !== index) })}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => update({ colors: [...draft.colors, { roleLabel: 'גוון תומך 1', name: '', hex: '#CCCCCC' }] })}
                >
                  <Plus className="h-3.5 w-3.5" /> הוספת גוון
                </button>
                <button type="button" className={secondaryButton} onClick={() => setShowPaste((v) => !v)}>
                  <ClipboardPaste className="h-3.5 w-3.5" /> הדבקת רשימת גוונים
                </button>
              </div>
              {showPaste && (
                <div className="mt-3 space-y-2 rounded-sm border border-[#E8DED2] bg-[#FBF9F6] p-3">
                  <p className="text-xs text-[#6B6B6B]">שורה לכל גוון: שם, קוד צבע ואם יש — קוד טמבור. הראשון יהיה גוון הקיר והאחרון גוון הדגש.</p>
                  <textarea
                    className={`${inputClass} h-28 font-mono`}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={'שמנת חמה #E9D7BE 7015\nבז׳ בהיר #DAC8B7\nטאופ חם #C8BDAE\nמרווה מאובקת #AEB29B'}
                  />
                  <button type="button" className={primaryButton} onClick={applyPaste}>
                    החלפת הגוונים ברשימה הזו
                  </button>
                </div>
              )}
            </Step>

            <Step
              n={3}
              title="באילו נושאים להציע את הסקלה?"
              hint="כל נושא שמסמנים מקבל חבילה בגוון הזה. חבילה חדשה מתחילה עם רשימת הקניות של הנושא מגוון אחר — אפשר לעדכן אותה אחר כך ב״חבילות, מוצרים וקישורים״."
            >
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-[#F3EDE5] px-3 py-1 text-[#3C3834]">נבחרו {themeKeys.size} מתוך {ALL_THEMES.length} נושאים</span>
                <button type="button" className="text-[#8B7340] hover:underline" onClick={() => toggleThemes(ALL_THEMES.map((r) => r.key), true)}>
                  סימון הכל
                </button>
                <button type="button" className="text-[#8B7340] hover:underline" onClick={() => setThemeKeys(new Set())}>
                  ניקוי
                </button>
              </div>
              <div className="space-y-4">
                {CATALOG_GENDERS.map(({ id: gender }) => (
                  <div key={gender}>
                    <p className="mb-1.5 text-sm font-medium text-[#4A4A4A]">{GENDER_LABEL[gender]}</p>
                    <div className="grid gap-2 md:grid-cols-3">
                      {PACKAGE_AGE_GROUPS.map(({ id: ageId, label }) => {
                        const refs = ALL_THEMES.filter((r) => r.gender === gender && r.ageId === ageId)
                        const allOn = refs.every((r) => themeKeys.has(r.key))
                        return (
                          <div key={ageId} className="rounded-sm border border-[#EFE8DF] p-2.5">
                            <div className="mb-1.5 flex items-center justify-between text-xs">
                              <span className="text-[#6B6B6B]">{label}</span>
                              <button type="button" className="text-[#8B7340] hover:underline" onClick={() => toggleThemes(refs.map((r) => r.key), !allOn)}>
                                {allOn ? 'ניקוי' : 'הכל'}
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {refs.map((ref) => {
                                const on = themeKeys.has(ref.key)
                                return (
                                  <button
                                    key={ref.key}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => toggleThemes([ref.key], !on)}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                                      on ? 'border-[#8B7340] bg-[#F3EDE5] text-[#3C3834]' : 'border-[#E8DED2] bg-white text-[#6F6A64] hover:bg-[#F9F7F4]'
                                    }`}
                                  >
                                    {on && <Check className="h-3 w-3" />}
                                    {ref.name}
                                  </button>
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
            </Step>

            <div className="rounded-sm border border-[#EFE8DF] bg-white">
              <button type="button" className="flex w-full items-center justify-between px-5 py-3 text-sm text-[#6B6B6B]" onClick={() => setShowAdvanced((v) => !v)}>
                הגדרות מתקדמות (לא חובה)
                {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showAdvanced && (
                <div className="space-y-3 border-t border-[#EFE8DF] px-5 py-4">
                  <div>
                    <label className={labelClass}>מילות מפתח (מופרדות בפסיק) — כשלקוח כותב צבע מועדף שמכיל אחת מהן, תוצע לו הסקלה הזו</label>
                    <input
                      className={inputClass}
                      value={draft.questionnaireKeywords.join(', ')}
                      onChange={(e) => update({ questionnaireKeywords: e.target.value.split(',').map((k) => k.trim()).filter(Boolean) })}
                      placeholder="סגול, לבנדר"
                    />
                  </div>
                  {draft.id && <p className="text-xs text-[#7E7469]" dir="ltr">id: {draft.id}</p>}
                </div>
              )}
            </div>

            {problems.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-[#A05A5A]">
                <AlertCircle className="h-3.5 w-3.5" /> {problems.join(' · ')}
              </p>
            )}
            {message && <p className="text-sm text-[#55634A]">{message}</p>}
            {dirty && !message && <p className="text-xs text-[#8B6A2B]">יש שינויים שלא נשמרו</p>}

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={primaryButton} disabled={saving || problems.length > 0} onClick={save}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isNew ? 'שמירת הסקלה' : 'שמירת השינויים'}
              </button>
              <button type="button" className={secondaryButton} onClick={() => open(null)}>
                סגירה
              </button>
              {!isNew && (
                <button type="button" className="mr-auto inline-flex items-center gap-1.5 text-sm text-[#A05A5A] hover:underline" onClick={remove}>
                  <Trash2 className="h-4 w-4" /> מחיקת הסקלה
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
