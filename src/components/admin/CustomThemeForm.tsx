import { useState } from 'react'
import { AlertCircle, Check, Eye, EyeOff, Loader2, Trash2 } from 'lucide-react'
import type { ColorScale } from '../../data/colorScales'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG, type CatalogGender, type PackageAgeGroupId } from '../../data/packageCatalog'
import { newCustomThemeId, type CustomTheme } from '../../data/customThemes'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'

const DEFAULT_SCALES = ['warm-natural', 'calming-blues', 'happy-colorful', 'elegant-grays']

/** Admin › "נושא חדש": adds a theme to the site, or edits one the admin added. */
export function CustomThemeForm({
  theme,
  colorScales,
  onSave,
  onDelete,
  onCancel,
  missing = [],
}: {
  theme?: CustomTheme
  colorScales: ColorScale[]
  onSave: (theme: CustomTheme, scaleIds?: string[]) => Promise<void>
  onDelete: (theme: CustomTheme) => Promise<void>
  onCancel: () => void
  /** What the theme still lacks for publishing (empty = ready). */
  missing?: string[]
}) {
  const isNew = !theme
  const [gender, setGender] = useState<CatalogGender>(theme?.gender ?? 'boy')
  const [ageId, setAgeId] = useState<PackageAgeGroupId>(theme?.ageId ?? '0-2')
  const [name, setName] = useState(theme?.name ?? '')
  const [nameEn, setNameEn] = useState(theme?.nameEn ?? '')
  const [concept, setConcept] = useState(theme?.concept ?? '')
  // A new theme starts as a draft: editable here, offered to families only once published.
  const [hidden, setHidden] = useState(theme ? Boolean(theme.hidden) : true)
  const [scales, setScales] = useState<string[]>(() => {
    const defaults = DEFAULT_SCALES.filter((id) => colorScales.some((s) => s.id === id))
    return defaults.length ? defaults : colorScales.slice(0, 4).map((s) => s.id)
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const trimmed = name.trim()
  const duplicate = THEME_CATALOG[gender][ageId].some((t) => t.name.trim() === trimmed && t.id !== theme?.id)
  const problems = [
    !trimmed && 'חסר שם לנושא',
    duplicate && `כבר יש נושא בשם "${trimmed}" ב${CATALOG_GENDERS.find((g) => g.id === gender)?.label} ${ageId}`,
    isNew && scales.length === 0 && 'צריך לבחור לפחות גוון אחד',
  ].filter((p): p is string => Boolean(p))

  const toggleScale = (id: string) => setScales((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))

  const save = async () => {
    if (problems.length) return
    setSaving(true)
    setError('')
    try {
      const next: CustomTheme = {
        id: theme?.id ?? newCustomThemeId(),
        name: trimmed,
        ...(nameEn.trim() ? { nameEn: nameEn.trim() } : {}),
        gender,
        ageId,
        concept: concept.trim(),
        ...(hidden ? { hidden: true } : {}),
      }
      await onSave(next, isNew ? scales : undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!theme) return
    if (!confirm(`למחוק את הנושא "${theme.name}"?\nהוא יוסר מהשאלון. רכישות קיימות לא ייפגעו.`)) return
    setSaving(true)
    try {
      await onDelete(theme)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'המחיקה נכשלה')
      setSaving(false)
    }
  }

  const segment = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm transition-colors ${
      active ? 'border-[#4A4A4A] bg-[#4A4A4A] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A] hover:bg-[#F9F7F4]'
    } disabled:cursor-not-allowed disabled:opacity-60`

  return (
    <div className="space-y-4">
      <header>
        <h3 className="text-2xl font-light text-[#3C3834]">{isNew ? 'נושא חדש' : `עריכת "${theme.name}"`}</h3>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          {isNew
            ? 'הנושא יופיע בשאלון לילדים במגדר ובגיל שבוחרים, עם חבילה לכל גוון. אחרי השמירה מוסיפים לחבילות מוצרים וקישורים.'
            : 'שינוי השם והקונספט מתעדכן באתר מיד אחרי השמירה.'}
        </p>
      </header>

      <div className={cardClass}>
        <div className="grid gap-4">
          <div>
            <span className={labelClass}>למי הנושא?</span>
            <div className="flex flex-wrap gap-1.5">
              {CATALOG_GENDERS.map((g) => (
                <button key={g.id} type="button" disabled={!isNew} className={segment(gender === g.id)} onClick={() => setGender(g.id)}>
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className={labelClass}>גיל</span>
            <div className="flex flex-wrap gap-1.5">
              {PACKAGE_AGE_GROUPS.map((a) => (
                <button key={a.id} type="button" disabled={!isNew} className={segment(ageId === a.id)} onClick={() => setAgeId(a.id)}>
                  {a.label}
                </button>
              ))}
            </div>
            {!isNew && <p className="mt-1 text-[11px] text-[#7E7469]">אי אפשר לשנות מגדר וגיל לנושא קיים — אפשר ליצור נושא חדש במקום.</p>}
          </div>
          <label>
            <span className={labelClass}>שם הנושא (כך הוא יופיע בשאלון)</span>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="למשל: חיות הג׳ונגל" />
          </label>
          <label>
            <span className={labelClass}>שם הקולקציה באנגלית (מוצג מעל השם בעברית בכל האתר)</span>
            <input className={inputClass} dir="ltr" lang="en" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Jungle Tales" />
          </label>
          <label>
            <span className={labelClass}>הקונספט העיצובי (מוצג בעמוד החבילה)</span>
            <textarea
              className={`${inputClass} min-h-28`}
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder="כמה משפטים על האווירה, החומרים והאלמנטים בחדר..."
            />
          </label>
        </div>
      </div>

      {isNew && (
        <div className={cardClass}>
          <h4 className="text-base font-medium text-[#4A4A4A]">גוונים</h4>
          <p className="mb-3 text-xs text-[#6F6A64]">כל גוון שמסמנים הוא חבילה. המספר הוא סדר ההצגה בשאלון. מומלץ 4 גוונים.</p>
          <div className="flex flex-wrap gap-2">
            {colorScales.map((scale) => {
              const index = scales.indexOf(scale.id)
              const on = index >= 0
              return (
                <button
                  key={scale.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleScale(scale.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                    on ? 'border-[#8B7340] bg-[#F3EDE5] text-[#3C3834]' : 'border-[#E8DED2] bg-white text-[#6F6A64]'
                  }`}
                >
                  {on && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#8B7340] text-[10px] text-white">{index + 1}</span>}
                  <span className="flex gap-0.5">
                    {scale.colors.slice(0, 4).map((c, i) => (
                      <span key={i} className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: c.hex }} />
                    ))}
                  </span>
                  {scale.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {isNew ? (
        <p className="rounded-sm bg-[#FBF4E6] px-3 py-2 text-xs text-[#8B6A2B]">הנושא נשמר כטיוטה: ממלאים מוצרים והדמיות, ומפרסמים כשהכל מוכן.</p>
      ) : (
        <div className={cardClass}>
          <button
            type="button"
            className="flex items-center gap-2 text-sm text-[#4A4A4A] disabled:opacity-50"
            disabled={hidden && missing.length > 0}
            onClick={() => setHidden((v) => !v)}
          >
            {hidden ? <EyeOff className="h-4 w-4 text-[#A05A5A]" /> : <Eye className="h-4 w-4 text-[#55634A]" />}
            {hidden ? 'טיוטה — לא מוצע באתר. לחצו כדי לפרסם' : 'מפורסם באתר — לחצו כדי להחזיר לטיוטה'}
          </button>
          {hidden && missing.length > 0 && (
            <div className="mt-2 text-xs text-[#A05A5A]">
              <p>אי אפשר לפרסם עדיין — חסר:</p>
              <ul className="list-disc pr-5">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-1 text-xs text-[#6F6A64]">טיוטה נשמרת עם כל המוצרים וההדמיות שלה, רק לא מוצעת בשאלון.</p>
        </div>
      )}

      {problems.length > 0 && (trimmed || duplicate) && (
        <p className="flex items-center gap-1.5 text-xs text-[#A05A5A]">
          <AlertCircle className="h-3.5 w-3.5" /> {problems.join(' · ')}
        </p>
      )}
      {error && <p className="text-sm text-[#A05A5A]">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={primaryButton} disabled={saving || problems.length > 0} onClick={save}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {isNew ? 'הוספת הנושא לאתר' : 'שמירת השינויים'}
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          ביטול
        </button>
        {!isNew && (
          <button type="button" className="mr-auto inline-flex items-center gap-1.5 text-sm text-[#A05A5A] hover:underline" onClick={remove}>
            <Trash2 className="h-4 w-4" /> מחיקת הנושא
          </button>
        )}
      </div>
    </div>
  )
}
