import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  Eye,
  EyeOff,
  ImageIcon,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { visibleShoppingCategories } from '../data/themePackages'
import { DashboardTab } from '../components/admin/DashboardTab'
import { OrdersTab, type OrdersFilter } from '../components/admin/OrdersTab'
import { InfluencersTab } from '../components/admin/InfluencersTab'
import { VouchersTab, SettingsPanel } from '../components/admin/VouchersTab'
import { LinksTab } from '../components/admin/LinksTab'
import { PackageMappingTab } from '../components/admin/PackageMappingTab'
import { Header } from '../components/Header'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { themePackages as staticBasePackages } from '../data/themePackages'
import type { ThemePackage } from '../data/themePackages'
import type { ColorScale } from '../data/colorScales'
import {
  fetchProductImageUrl,
  productImagePreviewSrc,
} from '../utils/productImage'
import {
  BASE_PACKAGE_IDS,
  buildCatalogVariantId,
  expectedVariantCount,
  hasVariantPackages,
  catalogPathForPackageId,
  parseCatalogVariantId,
  parseVariantId,
  resolveCatalogVariant,
  resolveLegacyVariantId,
} from '../utils/packageVariants'
import { filterColorScalesForTheme } from '../data/themeColorScales'
import {
  CATALOG_GENDERS,
  PACKAGE_AGE_GROUPS,
  THEME_CATALOG,
  allCatalogThemeNames,
  findCatalogTheme,
  type CatalogGender,
  type CatalogTheme,
  type PackageAgeGroupId,
} from '../data/packageCatalog'

const QUESTIONNAIRE_THEMES = allCatalogThemeNames()

function PackageTreeNav({
  packages,
  colorScales,
  selectedId,
  onSelect,
}: {
  packages: ThemePackage[]
  colorScales: ColorScale[]
  selectedId: string | null
  onSelect: (pkg: ThemePackage) => void
}) {
  const [expandedGenders, setExpandedGenders] = useState<Set<CatalogGender>>(() => new Set())
  const [expandedAges, setExpandedAges] = useState<Set<string>>(() => new Set())
  const [expandedThemes, setExpandedThemes] = useState<Set<string>>(() => new Set())

  // Keep the selected package's branch open so the tree always shows where it sits.
  useEffect(() => {
    const path = selectedId ? catalogPathForPackageId(selectedId) : null
    if (!path) return
    setExpandedGenders((prev) => new Set(prev).add(path.gender))
    setExpandedAges((prev) => new Set(prev).add(`${path.gender}:${path.ageId}`))
    setExpandedThemes((prev) => new Set(prev).add(`${path.gender}:${path.ageId}:${path.themeId}`))
  }, [selectedId])

  const basePackages = staticBasePackages.filter((pkg) =>
    BASE_PACKAGE_IDS.includes(pkg.id as (typeof BASE_PACKAGE_IDS)[number]),
  )

  const toggle = <T extends string>(key: T, set: React.Dispatch<React.SetStateAction<Set<T>>>) => {
    set((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const ageKey = (gender: CatalogGender, ageId: PackageAgeGroupId) => `${gender}:${ageId}`
  const themeKey = (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) =>
    `${gender}:${ageId}:${themeId}`

  const isVariantSaved = (
    theme: CatalogTheme,
    gender: CatalogGender,
    ageId: PackageAgeGroupId,
    scaleId: string,
  ) => {
    const catalogId = buildCatalogVariantId(theme.id, gender, ageId, scaleId)
    if (packages.some((pkg) => pkg.id === catalogId)) return true
    const legacyId = resolveLegacyVariantId(theme, gender, ageId, scaleId)
    return legacyId ? packages.some((pkg) => pkg.id === legacyId) : false
  }

  const isVariantSelected = (
    theme: CatalogTheme,
    gender: CatalogGender,
    ageId: PackageAgeGroupId,
    scaleId: string,
  ) => {
    if (!selectedId) return false
    const catalogId = buildCatalogVariantId(theme.id, gender, ageId, scaleId)
    if (selectedId === catalogId) return true
    const legacyId = resolveLegacyVariantId(theme, gender, ageId, scaleId)
    return legacyId ? selectedId === legacyId : false
  }

  const selectVariant = (
    theme: CatalogTheme,
    gender: CatalogGender,
    ageId: PackageAgeGroupId,
    scale: ColorScale,
  ) => {
    const pkg = resolveCatalogVariant(
      packages,
      basePackages,
      colorScales,
      theme,
      gender,
      ageId,
      scale.id,
    )
    onSelect(pkg)
  }

  return (
    <div className="space-y-1">
      {CATALOG_GENDERS.map(({ id: gender, label: genderLabel }) => {
        const genderOpen = expandedGenders.has(gender)

        return (
          <div key={gender} className="rounded-sm border border-[#E8DED2] bg-white">
            <button
              type="button"
              onClick={() => toggle(gender, setExpandedGenders)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-right text-sm font-normal text-[#4A4A4A] hover:bg-[#F9F7F4]"
            >
              <span>{genderLabel}</span>
              {genderOpen ? (
                <ChevronDown className="h-4 w-4 flex-shrink-0 text-[#B5A99A]" />
              ) : (
                <ChevronLeft className="h-4 w-4 flex-shrink-0 text-[#B5A99A]" />
              )}
            </button>

            {genderOpen &&
              PACKAGE_AGE_GROUPS.map((ageGroup) => {
                const ageId = ageGroup.id
                const aKey = ageKey(gender, ageId)
                const ageOpen = expandedAges.has(aKey)
                const themes = THEME_CATALOG[gender][ageId]

                return (
                  <div key={aKey} className="border-t border-[#F0EBE4]">
                    <button
                      type="button"
                      onClick={() => toggle(aKey, setExpandedAges)}
                      className="flex w-full items-center justify-between px-4 py-2 text-right text-sm text-[#6B6B6B] hover:bg-[#F9F7F4]"
                    >
                      <span>{ageGroup.label}</span>
                      {ageOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-[#B5A99A]" />
                      ) : (
                        <ChevronLeft className="h-3.5 w-3.5 flex-shrink-0 text-[#B5A99A]" />
                      )}
                    </button>

                    {ageOpen && themes.length === 0 && (
                      <p className="border-t border-[#F0EBE4] bg-[#FDFCFB] px-4 py-3 text-xs text-[#B5A99A]">
                        נושאים יתווספו בהמשך
                      </p>
                    )}

                    {ageOpen &&
                      themes.map((theme) => {
                        const tKey = themeKey(gender, ageId, theme.id)
                        const themeOpen = expandedThemes.has(tKey)

                        return (
                          <div key={tKey} className="border-t border-[#F0EBE4]">
                            <button
                              type="button"
                              onClick={() => toggle(tKey, setExpandedThemes)}
                              className="flex w-full items-center justify-between px-5 py-2 text-right text-sm text-[#4A4A4A] hover:bg-[#F9F7F4]"
                            >
                              <span className="flex items-center gap-2">
                                {theme.name}
                                <span className="rounded-full bg-[#F3EEE8] px-1.5 py-0.5 text-[10px] text-[#8B8B8B]">
                                  {(() => {
                                    const scales = filterColorScalesForTheme(colorScales, gender, ageId, theme.id)
                                    const saved = scales.filter((scale) => isVariantSaved(theme, gender, ageId, scale.id)).length
                                    return `${saved}/${scales.length}`
                                  })()}
                                </span>
                              </span>
                              {themeOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-[#B5A99A]" />
                              ) : (
                                <ChevronLeft className="h-3.5 w-3.5 flex-shrink-0 text-[#B5A99A]" />
                              )}
                            </button>

                            {themeOpen && (
                              <div className="space-y-0.5 border-t border-[#F0EBE4] bg-[#FDFCFB] px-2 py-1">
                                {filterColorScalesForTheme(
                                  colorScales,
                                  gender,
                                  ageId,
                                  theme.id,
                                ).map((scale) => {
                                  const isSelected = isVariantSelected(
                                    theme,
                                    gender,
                                    ageId,
                                    scale.id,
                                  )
                                  const isSaved = isVariantSaved(theme, gender, ageId, scale.id)

                                  return (
                                    <button
                                      key={buildCatalogVariantId(theme.id, gender, ageId, scale.id)}
                                      type="button"
                                      onClick={() => selectVariant(theme, gender, ageId, scale)}
                                      className={`w-full rounded-sm px-3 py-2 text-right text-xs transition-colors ${
                                        isSelected
                                          ? 'bg-[#C8B6A6] text-white'
                                          : 'text-[#6B6B6B] hover:bg-[#F9F7F4]'
                                      }`}
                                    >
                                      <span className="block">{scale.name}</span>
                                      {!isSaved && (
                                        <span
                                          className={`mt-0.5 block text-[10px] ${isSelected ? 'text-white/80' : 'text-[#B5A99A]'}`}
                                        >
                                          טרם נשמר — ברירת מחדל
                                        </span>
                                      )}
                                    </button>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )
                      })}
                  </div>
                )
              })}
          </div>
        )
      })}
    </div>
  )
}

const DEFAULT_PACKAGE_IMAGE = /^\/assets\/packages\/[^/]+-(hero|wall|detail)\.svg$/

function sanitizePackageImages(pkg: ThemePackage): ThemePackage {
  const heroImage = DEFAULT_PACKAGE_IMAGE.test(pkg.heroImage) ? '' : pkg.heroImage
  const galleryImages = pkg.galleryImages.filter((url) => url && !DEFAULT_PACKAGE_IMAGE.test(url))
  return { ...pkg, heroImage, galleryImages }
}

function emptyScale(): ColorScale {
  return {
    id: '',
    name: '',
    questionnaireKeywords: [],
    colors: [{ roleLabel: 'גוון בסיס — קיר', name: '', hex: '#C8B6A6' }],
  }
}

const inputClass =
  'w-full rounded-sm border border-[#E8DED2] bg-[#F9F7F4] px-3 py-2 text-sm focus:ring-2 focus:ring-[#C8B6A6] focus:outline-none'
const labelClass = 'mb-1 block text-xs font-normal text-[#6B6B6B]'
const cardClass = 'rounded-sm border border-[#E8DED2] bg-white p-5 shadow-sm'
const PRODUCT_IMAGE_PLACEHOLDER = '/assets/packages/item-decor.svg'

function ImageField({
  value,
  onChange,
  onUpload,
  label,
  hint,
  size = 'sm',
  urlPlaceholder = 'כתובת תמונה או העלי קובץ',
  productLink,
}: {
  value: string
  onChange: (url: string) => void
  onUpload: (file: File) => Promise<string>
  label?: string
  hint?: string
  size?: 'sm' | 'lg'
  urlPlaceholder?: string
  productLink?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const previewSize = size === 'lg' ? 'h-32 w-full' : 'h-14 w-14 flex-shrink-0'
  const previewSrc = value ? productImagePreviewSrc(value) : value

  const handleFile = async (file: File) => {
    setBusy(true)
    try {
      const url = await onUpload(file)
      onChange(url)
    } catch {
      alert('העלאת התמונה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  const handleFetchFromLink = async () => {
    const link = productLink?.trim()
    if (!link) {
      alert('הוסיפו קישור קנייה לפני משיכת התמונה')
      return
    }

    setBusy(true)
    try {
      const result = await fetchProductImageUrl(link)
      if (result.imageUrl) {
        onChange(result.imageUrl)
      } else {
        alert(result.error ?? 'לא נמצאה תמונה לקישור הזה')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      {label && <label className={labelClass}>{label}</label>}
      {hint && <p className="text-xs leading-relaxed text-[#8B8B8B]">{hint}</p>}
      {size === 'lg' && value ? (
        <div className={`relative overflow-hidden rounded-sm border border-[#E8DED2] ${previewSize}`}>
          <img src={previewSrc} alt="" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white opacity-0 transition-opacity hover:opacity-100 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'החלפת תמונה'}
          </button>
        </div>
      ) : size === 'lg' ? (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className={`flex ${previewSize} flex-col items-center justify-center gap-2 rounded-sm border-2 border-dashed border-[#E8DED2] bg-[#F9F7F4] text-sm text-[#B5A99A] transition-colors hover:border-[#C8B6A6] hover:text-[#8B7340] disabled:opacity-50`}
        >
          {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Upload className="h-6 w-6" />}
          העלאת תמונה
        </button>
      ) : (
        <div className="flex items-center gap-3">
          {value ? (
            <img
              src={previewSrc}
              alt=""
              className={`${previewSize} rounded-sm border border-[#E8DED2] object-cover`}
            />
          ) : (
            <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-sm border border-dashed border-[#E8DED2] text-[10px] text-[#B5A99A]">
              אין
            </div>
          )}
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={urlPlaceholder}
            dir="ltr"
            className={`${inputClass} text-left`}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="flex flex-shrink-0 items-center gap-1 rounded-sm border border-[#C8B6A6] px-3 py-2 text-sm text-[#8B7340] transition-colors hover:bg-[#FFF9E6] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          </button>
          {productLink !== undefined && (
            <button
              type="button"
              onClick={handleFetchFromLink}
              disabled={busy || !productLink.trim()}
              title="משוך תמונה מקישור המוצר"
              className="flex flex-shrink-0 items-center gap-1 rounded-sm border border-[#E8DED2] px-3 py-2 text-sm text-[#6B6B6B] transition-colors hover:bg-[#F9F7F4] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
            </button>
          )}
        </div>
      )}
      {size === 'lg' && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="או הדביקי כתובת תמונה קיימת"
          dir="ltr"
          className={`${inputClass} text-left text-xs`}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) handleFile(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}

function PackageImagesEditor({
  draft,
  update,
  onUpload,
}: {
  draft: ThemePackage
  update: (partial: Partial<ThemePackage>) => void
  onUpload: (file: File) => Promise<string>
}) {
  return (
    <div className={cardClass}>
      <h3 className="mb-1 text-lg font-normal text-[#4A4A4A]">תמונות עיצוב החבילה</h3>
      <p className="mb-5 text-sm leading-relaxed text-[#6B6B6B]">
        תמונות כלליות של החבילה — הדמיות, קירות, ותצוגות עיצוב שמוצגות ללקוחה בדף החבילה.
        זה נפרד מתמונות המוצרים ברשימת הקניות.
      </p>

      <ImageField
        label="תמונה ראשית"
        hint="מוצגת בגודל גדול בראש דף החבילה"
        size="lg"
        value={draft.heroImage}
        onChange={(url) => update({ heroImage: url })}
        onUpload={onUpload}
      />

      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <label className={labelClass}>גלריית עיצוב</label>
            <p className="text-xs text-[#8B8B8B]">תמונות נוספות — פינות חדר, פרטים, השראה</p>
          </div>
          <button
            type="button"
            onClick={() => update({ galleryImages: [...draft.galleryImages, ''] })}
            className="flex items-center gap-1 text-sm text-[#C8B6A6] hover:underline"
          >
            <Plus className="h-4 w-4" /> תמונה
          </button>
        </div>

        {draft.galleryImages.length === 0 ? (
          <p className="rounded-sm border border-dashed border-[#E8DED2] bg-[#F9F7F4] px-4 py-6 text-center text-sm text-[#B5A99A]">
            אין תמונות בגלריה — לחצי &quot;תמונה&quot; להוספה
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {draft.galleryImages.map((image, index) => (
              <div key={index} className="relative rounded-sm border border-[#E8DED2] bg-[#F9F7F4] p-3">
                <button
                  type="button"
                  onClick={() =>
                    update({ galleryImages: draft.galleryImages.filter((_, i) => i !== index) })
                  }
                  className="absolute top-2 left-2 z-10 rounded-sm bg-white/90 p-1 text-[#B5A99A] shadow-sm hover:text-[#A05A5A]"
                  aria-label="הסרת תמונה"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <ImageField
                  size="lg"
                  value={image}
                  onChange={(url) => {
                    const next = [...draft.galleryImages]
                    next[index] = url
                    update({ galleryImages: next })
                  }}
                  onUpload={onUpload}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function HierarchyPath({ packageId, colorScales }: { packageId: string; colorScales: ColorScale[] }) {
  const path = catalogPathForPackageId(packageId)
  if (!path) return null
  const scaleId = parseCatalogVariantId(packageId)?.colorScaleId ?? parseVariantId(packageId)?.colorScaleId
  const steps = [
    CATALOG_GENDERS.find((entry) => entry.id === path.gender)?.label,
    PACKAGE_AGE_GROUPS.find((entry) => entry.id === path.ageId)?.label,
    findCatalogTheme(path.gender, path.ageId, path.themeId)?.name,
    colorScales.find((scale) => scale.id === scaleId)?.name,
  ].filter((step): step is string => Boolean(step))

  return (
    <div className="mb-4 rounded-sm border border-[#E8DED2] bg-[#FBF9F6] px-4 py-3">
      <p className="mb-1 text-xs text-[#8B8B8B]">מיקום בהיררכיה: מין ← גיל ← נושא ← סקלת צבעים</p>
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-[#4A4A4A]">
        {steps.map((step, index) => (
          <span key={`${step}-${index}`} className="flex items-center gap-1.5">
            {index > 0 && <ChevronLeft className="h-3.5 w-3.5 text-[#B5A99A]" />}
            <span className={index === steps.length - 1 ? 'font-normal' : ''}>{step}</span>
          </span>
        ))}
      </p>
      <p className="mt-1 text-xs text-[#8B8B8B]">המין, הגיל והנושא נקבעים לפי המקום בעץ ולכן נעולים לעריכה.</p>
    </div>
  )
}

function PackageEditor({
  draft,
  setDraft,
  colorScales,
  isNew,
  onSave,
  onSaveDraft,
  onDiscardDraft,
  draftSavedAt,
  onDelete,
  onUploadPackageImage,
  onUploadProductImage,
  saving,
}: {
  draft: ThemePackage
  setDraft: (pkg: ThemePackage) => void
  colorScales: ColorScale[]
  isNew: boolean
  onSave: () => void
  onSaveDraft: () => void
  onDiscardDraft: () => void
  draftSavedAt: string | null
  onDelete: () => void
  onUploadPackageImage: (file: File) => Promise<string>
  onUploadProductImage: (file: File) => Promise<string>
  saving: boolean
}) {
  const update = (partial: Partial<ThemePackage>) => setDraft({ ...draft, ...partial })
  // Packages that sit in the catalog tree get their gender, age and theme from the tree.
  const inHierarchy = catalogPathForPackageId(draft.id) !== null
  const [fetchingProductImages, setFetchingProductImages] = useState(false)
  const [previewing, setPreviewing] = useState(false)

  const moveInList = <T,>(list: T[], from: number, to: number): T[] => {
    if (to < 0 || to >= list.length) return list
    const next = [...list]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    return next
  }

  const moveItemToCategory = (fromCat: number, itemIndex: number, toCat: number) => {
    if (fromCat === toCat) return
    const next = draft.shoppingCategories.map((c) => ({ ...c, items: [...c.items] }))
    const [item] = next[fromCat].items.splice(itemIndex, 1)
    next[toCat].items.push(item)
    update({ shoppingCategories: next })
  }

  const handleFetchAllProductImages = async () => {
    setFetchingProductImages(true)
    try {
      const next = draft.shoppingCategories.map((category) => ({
        ...category,
        items: [...category.items],
      }))

      for (let catIndex = 0; catIndex < next.length; catIndex += 1) {
        for (let itemIndex = 0; itemIndex < next[catIndex].items.length; itemIndex += 1) {
          const item = next[catIndex].items[itemIndex]
          const link = item.link.trim()
          if (!link) continue

          const hasImage =
            item.image &&
            item.image !== PRODUCT_IMAGE_PLACEHOLDER &&
            item.image.startsWith('http')
          if (hasImage) continue

          const result = await fetchProductImageUrl(link)
          if (result.imageUrl) {
            next[catIndex].items[itemIndex] = { ...item, image: result.imageUrl }
            update({ shoppingCategories: next.map((c) => ({ ...c, items: [...c.items] })) })
          }
        }
      }
    } finally {
      setFetchingProductImages(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className={cardClass}>
        <h3 className="mb-4 text-lg font-normal text-[#4A4A4A]">פרטי חבילה</h3>
        <HierarchyPath packageId={draft.id} colorScales={colorScales} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>מזהה (id)</label>
            <input
              type="text"
              value={draft.id}
              onChange={(e) => update({ id: e.target.value.trim() })}
              disabled={!isNew}
              dir="ltr"
              className={`${inputClass} text-left disabled:opacity-60`}
            />
          </div>
          <div>
            <label className={labelClass}>שם החבילה</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => update({ name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>נושא (תצוגה)</label>
            <input
              type="text"
              value={draft.theme}
              onChange={(e) => update({ theme: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>נושא בשאלון (קובע איזו חבילה מקבלים)</label>
            <select
              value={draft.questionnaireTheme}
              onChange={(e) => update({ questionnaireTheme: e.target.value })}
              disabled={inHierarchy}
              className={`${inputClass} disabled:opacity-60`}
            >
              {QUESTIONNAIRE_THEMES.map((theme) => (
                <option key={theme} value={theme}>
                  {theme}
                </option>
              ))}
              {!QUESTIONNAIRE_THEMES.includes(draft.questionnaireTheme) && (
                <option value={draft.questionnaireTheme}>{draft.questionnaireTheme}</option>
              )}
            </select>
          </div>
          <div>
            <label className={labelClass}>מחיר (₪)</label>
            <input
              type="number"
              value={draft.price}
              onChange={(e) => update({ price: Number(e.target.value) })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>מין</label>
            <select
              value={draft.gender}
              onChange={(e) => update({ gender: e.target.value as ThemePackage['gender'] })}
              disabled={inHierarchy}
              className={`${inputClass} disabled:opacity-60`}
            >
              <option value="unisex">יוניסקס</option>
              <option value="boy">בנים</option>
              <option value="girl">בנות</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>גיל מינימלי</label>
            <input
              type="number"
              value={draft.ageRange[0]}
              onChange={(e) => update({ ageRange: [Number(e.target.value), draft.ageRange[1]] })}
              disabled={inHierarchy}
              className={`${inputClass} disabled:opacity-60`}
            />
          </div>
          <div>
            <label className={labelClass}>גיל מקסימלי</label>
            <input
              type="number"
              value={draft.ageRange[1]}
              onChange={(e) => update({ ageRange: [draft.ageRange[0], Number(e.target.value)] })}
              disabled={inHierarchy}
              className={`${inputClass} disabled:opacity-60`}
            />
          </div>
        </div>
        <div className="mt-4">
          <label className={labelClass}>תיאור</label>
          <textarea
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
            rows={2}
            className={inputClass}
          />
        </div>
      </div>

      <div className={cardClass}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-normal text-[#4A4A4A]">פלטת צבעים</h3>
          <button
            type="button"
            onClick={() => update({ colorPalette: [...draft.colorPalette, '#CCCCCC'] })}
            className="flex items-center gap-1 text-sm text-[#C8B6A6] hover:underline"
          >
            <Plus className="h-4 w-4" /> צבע
          </button>
        </div>
        <div className="flex flex-wrap gap-3">
          {draft.colorPalette.map((color, index) => (
            <div key={index} className="flex flex-col items-center gap-1">
              <input
                type="color"
                value={color}
                onChange={(e) => {
                  const next = [...draft.colorPalette]
                  next[index] = e.target.value
                  update({ colorPalette: next })
                }}
                className="h-10 w-10 cursor-pointer rounded-full border border-[#E8DED2]"
              />
              <button
                type="button"
                onClick={() =>
                  update({ colorPalette: draft.colorPalette.filter((_, i) => i !== index) })
                }
                className="text-[#B5A99A] hover:text-[#A05A5A]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <PackageImagesEditor draft={draft} update={update} onUpload={onUploadPackageImage} />

      <div className={cardClass}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-normal text-[#4A4A4A]">רשימת קניות וקישורים</h3>
            <p className="mt-1 text-sm text-[#6B6B6B]">
              מוצרים לרכישה — כל פריט כולל קישור ותמונת מוצר קטנה (נפרד מתמונות העיצוב למעלה)
            </p>
          </div>
          <div className="flex flex-shrink-0 flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleFetchAllProductImages}
              disabled={fetchingProductImages}
              className="flex items-center gap-1 text-sm text-[#8B7340] hover:underline disabled:opacity-50"
            >
              {fetchingProductImages ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
              משוך תמונות
            </button>
            <button
              type="button"
              onClick={() =>
                update({
                  shoppingCategories: [
                    ...draft.shoppingCategories,
                    { category: 'קטגוריה חדשה', items: [] },
                  ],
                })
              }
              className="flex items-center gap-1 text-sm text-[#C8B6A6] hover:underline"
            >
              <Plus className="h-4 w-4" /> קטגוריה
            </button>
          </div>
        </div>

        <div className="space-y-5">
          {draft.shoppingCategories.map((category, catIndex) => (
            <div key={catIndex} className="rounded-sm border border-[#E8DED2] p-4">
              <div className="mb-3 flex items-center gap-2">
                <input
                  type="text"
                  value={category.category}
                  onChange={(e) => {
                    const next = [...draft.shoppingCategories]
                    next[catIndex] = { ...category, category: e.target.value }
                    update({ shoppingCategories: next })
                  }}
                  className={`${inputClass} font-normal`}
                />
                <button
                  type="button"
                  aria-label="הזזת הקטגוריה למעלה"
                  disabled={catIndex === 0}
                  onClick={() => update({ shoppingCategories: moveInList(draft.shoppingCategories, catIndex, catIndex - 1) })}
                  className="flex-shrink-0 text-[#B5A99A] hover:text-[#4A4A4A] disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="הזזת הקטגוריה למטה"
                  disabled={catIndex === draft.shoppingCategories.length - 1}
                  onClick={() => update({ shoppingCategories: moveInList(draft.shoppingCategories, catIndex, catIndex + 1) })}
                  className="flex-shrink-0 text-[#B5A99A] hover:text-[#4A4A4A] disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (category.items.length > 0 && !confirm(`למחוק את הקטגוריה "${category.category}" ואת ${category.items.length} הפריטים בה?`)) return
                    update({
                      shoppingCategories: draft.shoppingCategories.filter((_, i) => i !== catIndex),
                    })
                  }}
                  className="flex-shrink-0 text-[#B5A99A] hover:text-[#A05A5A]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                {category.items.map((item, itemIndex) => {
                  const updateItem = (partial: Partial<typeof item>) => {
                    const next = [...draft.shoppingCategories]
                    const items = [...category.items]
                    items[itemIndex] = { ...item, ...partial }
                    next[catIndex] = { ...category, items }
                    update({ shoppingCategories: next })
                  }
                  return (
                    <div key={itemIndex} className={`rounded-sm p-3 ${item.hidden ? 'bg-[#F1EEEA] opacity-70' : 'bg-[#F9F7F4]'}`}>
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-[#6B6B6B]">
                        <button
                          type="button"
                          onClick={() => updateItem({ hidden: !item.hidden })}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E8DED2] bg-white px-2 py-0.5 hover:bg-[#F3EEE8]"
                        >
                          {item.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {item.hidden ? 'מוסתר מהלקוחות' : 'מוצג'}
                        </button>
                        <button
                          type="button"
                          aria-label="הזזת הפריט למעלה"
                          disabled={itemIndex === 0}
                          onClick={() => {
                            const next = [...draft.shoppingCategories]
                            next[catIndex] = { ...category, items: moveInList(category.items, itemIndex, itemIndex - 1) }
                            update({ shoppingCategories: next })
                          }}
                          className="disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="הזזת הפריט למטה"
                          disabled={itemIndex === category.items.length - 1}
                          onClick={() => {
                            const next = [...draft.shoppingCategories]
                            next[catIndex] = { ...category, items: moveInList(category.items, itemIndex, itemIndex + 1) }
                            update({ shoppingCategories: next })
                          }}
                          className="disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {draft.shoppingCategories.length > 1 && (
                          <select
                            value={catIndex}
                            onChange={(e) => moveItemToCategory(catIndex, itemIndex, Number(e.target.value))}
                            className="rounded-sm border border-[#E8DED2] bg-white px-1 py-0.5"
                            aria-label="העברה לקטגוריה"
                          >
                            {draft.shoppingCategories.map((c, i) => (
                              <option key={i} value={i}>
                                {i === catIndex ? `בקטגוריה: ${c.category}` : `העברה ל: ${c.category}`}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="mb-2 flex items-start gap-2">
                        <div className="flex-1 space-y-2">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateItem({ name: e.target.value })}
                            placeholder="שם הפריט"
                            className={inputClass}
                          />
                          <input
                            type="text"
                            value={item.link}
                            onChange={(e) => updateItem({ link: e.target.value })}
                            placeholder="קישור קנייה"
                            dir="ltr"
                            className={`${inputClass} text-left`}
                          />
                          <input
                            type="text"
                            value={item.notes ?? ''}
                            onChange={(e) => updateItem({ notes: e.target.value })}
                            placeholder="הערות"
                            className={inputClass}
                          />
                          <ImageField
                            label="תמונת מוצר"
                            hint="תמונה קטנה לרשימת הקניות — לחצי על כפתור התמונה כדי למשוך אוטומטית מקישור AliExpress"
                            value={item.image}
                            onChange={(url) => updateItem({ image: url })}
                            onUpload={onUploadProductImage}
                            productLink={item.link}
                            urlPlaceholder="קישור לתמונת המוצר"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...draft.shoppingCategories]
                            next[catIndex] = {
                              ...category,
                              items: category.items.filter((_, i) => i !== itemIndex),
                            }
                            update({ shoppingCategories: next })
                          }}
                          className="flex-shrink-0 text-[#B5A99A] hover:text-[#A05A5A]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )
                })}
                <button
                  type="button"
                  onClick={() => {
                    const next = [...draft.shoppingCategories]
                    next[catIndex] = {
                      ...category,
                      items: [
                        ...category.items,
                        { name: '', link: '', notes: '', image: PRODUCT_IMAGE_PLACEHOLDER },
                      ],
                    }
                    update({ shoppingCategories: next })
                  }}
                  className="flex items-center gap-1 text-sm text-[#C8B6A6] hover:underline"
                >
                  <Plus className="h-4 w-4" /> פריט
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {draftSavedAt && (
        <p className="rounded-sm border border-[#F0DFC0] bg-[#FBF3E3] px-4 py-2 text-sm text-[#8B6A2B]">
          יש טיוטה שלא פורסמה (נשמרה ב־{new Date(draftSavedAt).toLocaleString('he-IL')}). הלקוחות עדיין רואים את הגרסה
          המפורסמת.
          <button type="button" onClick={onDiscardDraft} className="ms-2 underline">
            ביטול הטיוטה
          </button>
        </p>
      )}

      {previewing && <PackagePreviewModal pkg={draft} onClose={() => setPreviewing(false)} />}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !draft.id || !draft.name}
          className="flex items-center gap-2 rounded-sm bg-[#C8B6A6] px-6 py-2.5 text-white transition-colors hover:bg-[#B5A99A] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          פרסום לאתר
        </button>
        <button
          type="button"
          onClick={onSaveDraft}
          disabled={saving || !draft.id || !draft.name}
          className="flex items-center gap-2 rounded-sm border border-[#C8B6A6] px-6 py-2.5 text-[#8B7340] transition-colors hover:bg-[#F9F7F4] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          שמירת טיוטה
        </button>
        <button
          type="button"
          onClick={() => setPreviewing(true)}
          className="flex items-center gap-2 rounded-sm border border-[#E8DED2] px-6 py-2.5 text-[#4A4A4A] transition-colors hover:bg-[#F9F7F4]"
        >
          <Eye className="h-4 w-4" />
          תצוגה מקדימה
        </button>
        {!isNew && (
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center gap-2 rounded-sm border border-[#E8C5C5] px-6 py-2.5 text-[#A05A5A] transition-colors hover:bg-[#FCF0F0]"
          >
            <Trash2 className="h-4 w-4" />
            מחיקה
          </button>
        )}
      </div>
    </div>
  )
}

/** How the package looks to a customer: hidden items and empty categories are left out. */
function PackagePreviewModal({ pkg, onClose }: { pkg: ThemePackage; onClose: () => void }) {
  const categories = visibleShoppingCategories(pkg.shoppingCategories)
  const images = [pkg.heroImage, ...pkg.galleryImages].filter(Boolean)
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-lg bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#8B8B8B]">תצוגה מקדימה — כך הלקוחות יראו את החבילה</p>
            <h2 className="text-2xl font-light text-[#3C3834]">{pkg.name}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="סגירה" className="text-[#8B8B8B]">
            <X className="h-5 w-5" />
          </button>
        </div>
        {pkg.description && <p className="mb-4 text-sm text-[#6B6B6B]">{pkg.description}</p>}
        {images.length > 0 && (
          <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {images.slice(0, 6).map((src, i) => (
              <img key={i} src={src} alt="" className="aspect-[4/3] w-full rounded-sm object-cover" />
            ))}
          </div>
        )}
        {categories.map((category, i) => (
          <section key={i} className="mb-5">
            <h3 className="mb-2 text-lg text-[#4A4A4A]">{category.category}</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {category.items.map((item, j) => (
                <div key={j} className="flex items-center gap-3 rounded-sm border border-[#F1ECE5] p-2">
                  <img src={productImagePreviewSrc(item.image)} alt="" className="h-12 w-12 rounded-sm object-cover" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-[#3C3834]">{item.name || 'פריט ללא שם'}</p>
                    {item.notes && <p className="truncate text-xs text-[#8B8B8B]">{item.notes}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

function ColorScaleEditor({
  draft,
  setDraft,
  isNew,
  onSave,
  onDelete,
  saving,
}: {
  draft: ColorScale
  setDraft: (scale: ColorScale) => void
  isNew: boolean
  onSave: () => void
  onDelete: () => void
  saving: boolean
}) {
  const update = (partial: Partial<ColorScale>) => setDraft({ ...draft, ...partial })

  return (
    <div className="space-y-5">
      <div className={cardClass}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>מזהה (id)</label>
            <input
              type="text"
              value={draft.id}
              onChange={(e) => update({ id: e.target.value.trim() })}
              disabled={!isNew}
              dir="ltr"
              className={`${inputClass} text-left disabled:opacity-60`}
            />
          </div>
          <div>
            <label className={labelClass}>שם הסקלה</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => update({ name: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
        <div className="mt-4">
          <label className={labelClass}>תיאור קצר (מוצג מתחת לשם הסקלה בעמוד החבילה)</label>
          <input
            type="text"
            value={draft.description ?? ''}
            onChange={(e) => update({ description: e.target.value })}
            placeholder="למראה נקי ואלגנטי שיוצר שקט בעין..."
            className={inputClass}
          />
        </div>
        <div className="mt-4">
          <label className={labelClass}>
            מילות מפתח מהשאלון (מופרדות בפסיק — קובעות אילו צבעים מקבלים לכל בחירה)
          </label>
          <input
            type="text"
            value={draft.questionnaireKeywords.join(', ')}
            onChange={(e) =>
              update({
                questionnaireKeywords: e.target.value
                  .split(',')
                  .map((keyword) => keyword.trim())
                  .filter(Boolean),
              })
            }
            placeholder="חמים, כחול"
            className={inputClass}
          />
        </div>
      </div>

      <div className={cardClass}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-normal text-[#4A4A4A]">גוונים</h3>
          <button
            type="button"
            onClick={() =>
              update({ colors: [...draft.colors, { roleLabel: 'גוון תומך', name: '', hex: '#CCCCCC' }] })
            }
            className="flex items-center gap-1 text-sm text-[#C8B6A6] hover:underline"
          >
            <Plus className="h-4 w-4" /> גוון
          </button>
        </div>
        <div className="space-y-3">
          {draft.colors.map((color, index) => {
            const updateColor = (partial: Partial<typeof color>) => {
              const next = [...draft.colors]
              next[index] = { ...color, ...partial }
              update({ colors: next })
            }
            return (
              <div key={index} className="flex items-center gap-2 rounded-sm bg-[#F9F7F4] p-3">
                <input
                  type="color"
                  value={color.hex}
                  onChange={(e) => updateColor({ hex: e.target.value })}
                  className="h-10 w-10 flex-shrink-0 cursor-pointer rounded-full border border-[#E8DED2]"
                />
                <input
                  type="text"
                  value={color.roleLabel}
                  onChange={(e) => updateColor({ roleLabel: e.target.value })}
                  placeholder="תפקיד (בסיס/תומך/דגש)"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={color.name}
                  onChange={(e) => updateColor({ name: e.target.value })}
                  placeholder="שם הגוון"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={color.code ?? ''}
                  onChange={(e) => updateColor({ code: e.target.value })}
                  placeholder="קוד"
                  dir="ltr"
                  className={`${inputClass} text-left`}
                />
                <button
                  type="button"
                  onClick={() => update({ colors: draft.colors.filter((_, i) => i !== index) })}
                  className="flex-shrink-0 text-[#B5A99A] hover:text-[#A05A5A]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !draft.id || !draft.name}
          className="flex items-center gap-2 rounded-sm bg-[#C8B6A6] px-6 py-2.5 text-white transition-colors hover:bg-[#B5A99A] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          שמירה
        </button>
        {!isNew && (
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center gap-2 rounded-sm border border-[#E8C5C5] px-6 py-2.5 text-[#A05A5A] transition-colors hover:bg-[#FCF0F0]"
          >
            <Trash2 className="h-4 w-4" />
            מחיקה
          </button>
        )}
      </div>
    </div>
  )
}

type AdminTab = 'dashboard' | 'orders' | 'influencers' | 'vouchers' | 'links' | 'packages' | 'mapping' | 'colors' | 'settings'

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'dashboard', label: 'דאשבורד' },
  { id: 'orders', label: 'הזמנות' },
  { id: 'influencers', label: 'משפיעניות וקופונים' },
  { id: 'vouchers', label: 'שוברי מתנה' },
  { id: 'links', label: 'קישורים שבורים' },
  { id: 'packages', label: 'חבילות ותוכן' },
  { id: 'mapping', label: 'מיפוי חבילות' },
  { id: 'colors', label: 'סקלות צבעים' },
  { id: 'settings', label: 'הגדרות' },
]

export function AdminPage() {
  const { user } = useAuth()
  const {
    packages,
    colorScales,
    loading,
    persisted,
    savePackage,
    savePackageDraft,
    discardPackageDraft,
    loadPackageDrafts,
    deletePackage,
    saveColorScale,
    deleteColorScale,
    seedFromStatic,
    uploadImage,
  } = useData()

  const [searchParams, setSearchParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'dashboard') as AdminTab
  const setTab = (next: AdminTab) => setSearchParams({ tab: next }, { replace: true })
  const [ordersFilter, setOrdersFilter] = useState<OrdersFilter>({})
  const showOrders = (filter: OrdersFilter) => {
    setOrdersFilter(filter)
    setTab('orders')
  }
  const [drafts, setDrafts] = useState<Record<string, { draft: ThemePackage; updatedAt: string }>>({})

  useEffect(() => {
    if (user?.isAdmin) void loadPackageDrafts().then(setDrafts)
  }, [user, loadPackageDrafts])
  const [packageDraft, setPackageDraft] = useState<ThemePackage | null>(null)
  const [scaleDraft, setScaleDraft] = useState<ColorScale | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [saving, setSaving] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const seedAttemptedRef = useRef(false)
  const packagesRef = useRef(packages)
  const colorScalesRef = useRef(colorScales)
  packagesRef.current = packages
  colorScalesRef.current = colorScales

  useEffect(() => {
    const currentPackages = packagesRef.current
    const currentScales = colorScalesRef.current
    const needsVariants =
      !hasVariantPackages(currentPackages) ||
      currentPackages.length < expectedVariantCount(currentScales.length)

    if (
      user?.isAdmin &&
      !loading &&
      (!persisted || needsVariants) &&
      !seeding &&
      !seedAttemptedRef.current
    ) {
      seedAttemptedRef.current = true
      setSeeding(true)
      seedFromStatic()
        .catch(() => {
          seedAttemptedRef.current = false
        })
        .finally(() => setSeeding(false))
    }
  }, [user, loading, persisted, seeding, seedFromStatic])

  const handleSavePackage = async () => {
    if (!packageDraft) return
    if (isNew && packages.some((p) => p.id === packageDraft.id)) {
      alert('כבר קיימת חבילה עם המזהה הזה')
      return
    }
    if (!confirm('לפרסם את השינויים? הם יופיעו מיד באתר.')) return
    setSaving(true)
    try {
      await savePackage(packageDraft)
      setDrafts(await loadPackageDrafts())
      setPackageDraft(null)
      setIsNew(false)
    } catch {
      alert('שמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveDraft = async () => {
    if (!packageDraft) return
    setSaving(true)
    try {
      await savePackageDraft(packageDraft)
      setDrafts(await loadPackageDrafts())
      setIsNew(false)
    } catch {
      alert('שמירת הטיוטה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  const handleDiscardDraft = async () => {
    if (!packageDraft || !confirm('לבטל את הטיוטה ולחזור לגרסה המפורסמת?')) return
    await discardPackageDraft(packageDraft.id)
    setDrafts(await loadPackageDrafts())
    const published = packages.find((p) => p.id === packageDraft.id)
    setPackageDraft(published ? sanitizePackageImages(structuredClone(published)) : null)
  }

  const handleDeletePackage = async () => {
    if (!packageDraft) return
    if (!confirm(`למחוק את החבילה "${packageDraft.name}"?`)) return
    setSaving(true)
    try {
      await deletePackage(packageDraft.id)
      setPackageDraft(null)
    } catch {
      alert('מחיקה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveScale = async () => {
    if (!scaleDraft) return
    if (isNew && colorScales.some((s) => s.id === scaleDraft.id)) {
      alert('כבר קיימת סקלה עם המזהה הזה')
      return
    }
    setSaving(true)
    try {
      await saveColorScale(scaleDraft)
      setScaleDraft(null)
      setIsNew(false)
    } catch {
      alert('שמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteScale = async () => {
    if (!scaleDraft) return
    if (!confirm(`למחוק את הסקלה "${scaleDraft.name}"?`)) return
    setSaving(true)
    try {
      await deleteColorScale(scaleDraft.id)
      setScaleDraft(null)
    } catch {
      alert('מחיקה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FDFCFB]">
      <Header />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="mb-1 text-3xl font-light text-[#4A4A4A]">לוח ניהול</h1>
          <p className="text-[#6B6B6B]">
            ניהול מכירות, משפיעניות, שוברים, חבילות, צבעים, קישורים ותמונות. שינויים בחבילות נשמרים כטיוטה עד שמפרסמים.
          </p>
          {seeding && (
            <p className="mt-2 flex items-center gap-2 text-sm text-[#8B7340]">
              <Loader2 className="h-4 w-4 animate-spin" /> טוען נתונים ראשוניים...
            </p>
          )}
        </div>

        <div className="mb-6 flex gap-1 overflow-x-auto border-b border-[#E8DED2]">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id)
                setPackageDraft(null)
                setScaleDraft(null)
                if (item.id !== 'orders') setOrdersFilter({})
              }}
              className={`shrink-0 px-4 py-2 text-sm whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'border-b-2 border-[#C8B6A6] text-[#4A4A4A]'
                  : 'text-[#8B8B8B] hover:text-[#4A4A4A]'
              }`}
            >
              {item.id === 'packages'
                ? `${item.label} (${packages.filter((p) => parseCatalogVariantId(p.id) || parseVariantId(p.id)).length || packages.length})`
                : item.id === 'colors'
                  ? `${item.label} (${colorScales.length})`
                  : item.label}
            </button>
          ))}
        </div>

        {tab === 'dashboard' && <DashboardTab onShowOrders={showOrders} />}
        {tab === 'orders' && <OrdersTab filter={ordersFilter} onClearFilter={() => setOrdersFilter({})} />}
        {tab === 'influencers' && <InfluencersTab onShowOrders={showOrders} />}
        {tab === 'vouchers' && <VouchersTab />}
        {tab === 'links' && <LinksTab />}
        {tab === 'mapping' && <PackageMappingTab />}
        {tab === 'settings' && <SettingsPanel />}

        {tab === 'packages' && (
          <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-[#8B8B8B]">
                מין ← גיל ← נושא ← סקלת צבעים. בחרי וריאנט לעריכה — וריאנטים שלא נשמרו מוצגים כברירת
                מחדל.
              </p>
              <PackageTreeNav
                packages={packages}
                colorScales={colorScales}
                selectedId={packageDraft?.id ?? null}
                onSelect={(pkg) => {
                  setPackageDraft(sanitizePackageImages(structuredClone(drafts[pkg.id]?.draft ?? pkg)))
                  setIsNew(!packages.some((p) => p.id === pkg.id))
                }}
              />
            </div>

            <div>
              {packageDraft ? (
                <PackageEditor
                  draft={packageDraft}
                  setDraft={setPackageDraft}
                  colorScales={colorScales}
                  isNew={isNew}
                  onSave={handleSavePackage}
                  onSaveDraft={handleSaveDraft}
                  onDiscardDraft={handleDiscardDraft}
                  draftSavedAt={drafts[packageDraft.id]?.updatedAt ?? null}
                  onDelete={handleDeletePackage}
                  onUploadPackageImage={(file) => uploadImage(file, 'package-gallery')}
                  onUploadProductImage={(file) => uploadImage(file, 'product')}
                  saving={saving}
                />
              ) : (
                <div className="rounded-sm border border-dashed border-[#E8DED2] p-12 text-center text-[#8B8B8B]">
                  בחרי חבילה לעריכה או צרי חבילה חדשה
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'colors' && (
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setScaleDraft(emptyScale())
                  setIsNew(true)
                }}
                className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#C8B6A6] px-4 py-2.5 text-white transition-colors hover:bg-[#B5A99A]"
              >
                <Plus className="h-4 w-4" /> סקלה חדשה
              </button>
              {colorScales.map((scale) => (
                <button
                  key={scale.id}
                  type="button"
                  onClick={() => {
                    setScaleDraft(structuredClone(scale))
                    setIsNew(false)
                  }}
                  className={`w-full rounded-sm border px-4 py-3 text-right transition-colors ${
                    scaleDraft?.id === scale.id && !isNew
                      ? 'border-[#C8B6A6] bg-[#F9F7F4]'
                      : 'border-[#E8DED2] bg-white hover:bg-[#F9F7F4]'
                  }`}
                >
                  <p className="text-sm font-normal text-[#4A4A4A]">{scale.name || scale.id}</p>
                  <div className="mt-1 flex gap-1">
                    {scale.colors.slice(0, 6).map((color, index) => (
                      <span
                        key={index}
                        className="h-3 w-3 rounded-full border border-[#E8DED2]"
                        style={{ backgroundColor: color.hex }}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>

            <div>
              {scaleDraft ? (
                <ColorScaleEditor
                  draft={scaleDraft}
                  setDraft={setScaleDraft}
                  isNew={isNew}
                  onSave={handleSaveScale}
                  onDelete={handleDeleteScale}
                  saving={saving}
                />
              ) : (
                <div className="rounded-sm border border-dashed border-[#E8DED2] p-12 text-center text-[#8B8B8B]">
                  בחרי סקלה לעריכה או צרי סקלה חדשה
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
