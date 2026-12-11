import { themeHasName } from '../data/packageCatalog'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { getYearsSincePurchase } from '../utils/auth'
import { clearQuestionnaireProgress, loadQuestionnaireProgress, saveQuestionnaireProgress, trackQuestionnaire } from '../utils/tracking'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { useSiteTexts, setPendingText } from '../data/siteTexts'
import { EditableText } from '../components/EditableText'
import { EditableImage } from '../components/EditableImage'
import { ArrowLeft, Atom, Bird, Bone, Car, Cloud, Compass, Crown, FerrisWheel, Fish, Flower2, Gamepad2, Info, Leaf, Minus, MoonStar, Mountain, Music, PaintRoller, Palette, PawPrint, Plus, Rainbow, Rocket, Shell, Ship, Shirt, Sparkles, Star, Tent, TreePine, Trophy, User, Waves, X, type LucideIcon } from 'lucide-react'
import { Sparkle } from '../components/BrushTitle'
import { Header } from '../components/Header'
import { Slider } from '../components/ui/slider'
import { useData } from '../contexts/DataContext'
import { getQuestionnaireOptionsForScales } from '../data/colorScales'
import { filterColorScalesForChild } from '../data/themeColorScales'
import {
  buildQuestionnaireSteps,
  emptyRoom,
  formatRoomNames,
  getQuestionnaireThemesForChild,
  normalizeRoom,
  roomDesignProfile,
  roomOrderMeta,
  isCrossAgeRoom,
  type AgeChoice,
  type CatalogGender,
  type QuestionnaireRoom,
  type RoomChild,
} from '../utils/questionnaire'
import { themeBought } from '../data/extraPackages'
import type { CatalogTheme } from '../data/packageCatalog'
import { BrandDivider, SectionLabel } from '../components/brand'

const genderOptions = [
  { value: 'boy' as const, label: 'בן' },
  { value: 'girl' as const, label: 'בת' },
]

/** Gender icons — one thin-line family: a boy (short hair, shirt), a girl (pigtails with bows, dress), and both. */
const ICON_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.3,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

function BoyIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...ICON_PROPS} data-icon="boy">
      <circle cx="12" cy="7.5" r="3.6" />
      <path d="M8.5 6.6c1.2-.2 2.4-1 3.1-2.1.7 1.1 2 1.9 3.9 2" />
      <path d="M6 20.5v-1.8a4.2 4.2 0 0 1 4.2-4.2h3.6a4.2 4.2 0 0 1 4.2 4.2v1.8" />
    </svg>
  )
}

function GirlIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...ICON_PROPS} data-icon="girl">
      <circle cx="12" cy="7" r="3.5" />
      <path d="M6 20v-1.5a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4V20" />
      <path d="M8.5 7.5 7 11" />
      <path d="M15.5 7.5 17 11" />
    </svg>
  )
}

function SiblingsIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...ICON_PROPS} data-icon="unisex">
      <circle cx="8" cy="8.5" r="2.8" />
      <path d="M5.6 7.9c.8-.1 1.6-.6 2.1-1.4.5.8 1.3 1.3 2.7 1.4" />
      <path d="M3.5 20v-1.4a3.3 3.3 0 0 1 3.3-3.3h2.4a3.3 3.3 0 0 1 3.3 3.3V20" />
      <circle cx="16.5" cy="8.5" r="2.8" />
      <path d="M14.1 8.2c.7-.3 1.7-1 2.4-2 .7 1 1.7 1.7 2.4 2" />
      <path d="M15 15.3h3l2.8 4.7h-8.6z" />
    </svg>
  )
}

/** Flying hero with cape — replaces the theater-masks glyph. */
function SuperheroIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="14.5" cy="5.2" r="2.1" />
      <path d="M13.6 7.4 9.2 13.8" />
      <path d="M12.8 9.2 6.2 6.8" />
      <path d="M12.2 10.4 14.2 13" />
      <path d="M13.2 8.2c2.8.6 5 2.8 6.2 6.2-2.2-.4-4.2.4-5.8 2.2" />
      <path d="M9.2 13.8 6.4 19.2" />
      <path d="M9.2 13.8 12.2 18.6" />
    </svg>
  )
}

const themeIcons: Record<string, LucideIcon> = {
  safari: PawPrint,
  adventures: Compass,
  'sea-ships': Ship,
  transport: Car,
  dinosaurs: Bone,
  gamers: Gamepad2,
  science: Atom,
  sports: Trophy,
  'flowers-dream-garden': Flower2,
  'magical-forest-animals': PawPrint,
  'moon-stars-sky': MoonStar,
  'sea-shells-treasures': Shell,
  'fairies-magic-forest': Sparkles,
  'fairytales-princesses': Crown,
  'unicorn-rainbow': Rainbow,
  'butterflies-birds': Bird,
  'floral-boho': Flower2,
  'fashion-style': Shirt,
  'music-dance-stage': Music,
  'sea-surfing-freedom': Waves,
  'nordic-forest': TreePine,
  'clouds-dreams': Cloud,
  'pastel-safari': PawPrint,
  'beaches-shells': Shell,
  'camping-nature': Tent,
  underwater: Fish,
  'sky-stars': Star,
  'circus-magic': FerrisWheel,
  'journeys-discovery': Compass,
  'nature-adventure': Mountain,
  'music-world': Music,
  'creation-inspiration': Palette,
  space: Rocket,
  'nature-explore': Leaf,
}

function ThemeGlyph({ themeId }: { themeId: string }) {
  if (themeId === 'junior-superheroes' || themeId === 'superheroes') {
    return <SuperheroIcon className="h-[42%] w-[42%] text-[#94775E]" />
  }
  const Icon = themeIcons[themeId] ?? Sparkles
  return <Icon className="h-[42%] w-[42%] text-[#94775E]" strokeWidth={1.4} />
}

function ThemePicker({
  title,
  names,
  gender,
  age,
  value,
  onChange,
  crossAge,
  isBought,
}: {
  title: string
  names: string
  gender: CatalogGender
  age: number
  value: string
  onChange: (theme: string) => void
  crossAge?: boolean
  /** Themes this room already had: shown last, marked, still selectable. */
  isBought?: (theme: CatalogTheme) => boolean
}) {
  const all = getQuestionnaireThemesForChild(gender, age)
  const themes = isBought ? [...all.filter((t) => !isBought(t)), ...all.filter((t) => isBought(t))] : all
  const { text, editing } = useSiteTexts()
  const subtitleTemplate = 'נושאים המותאמים לגיל של {name}'
  const subtitle = text('questionnaire.theme.subtitle', subtitleTemplate)
  const displaySubtitle = subtitle.split('{name}').join(names)
  const titleTemplate = title.replace(names, '{name}')
  const titleKey = crossAge ? 'questionnaire.theme.title.shared' : `questionnaire.theme.title.${gender}.${title.includes('אחד') ? 'multiple' : 'single'}`
  const titleValue = text(titleKey, titleTemplate)

  return (
    <div>
      <h2 className="mb-2 text-center text-[1.9rem] leading-tight font-normal text-[#3C3834] sm:text-[2.2rem]">{editing ? <EditableText k={titleKey}>{titleTemplate}</EditableText> : titleValue.split('{name}').join(names)}</h2>
      {crossAge ? (
        <div className="mb-6 flex items-start gap-2 bg-[#F1EEEA] px-4 py-3 text-sm leading-6 text-[#6F6A64]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C4B39A]" strokeWidth={1.6} />
          <p>
            הילדים בחדר בגילאים שונים, ולכן ריכזנו נושאים חוצי גילאים — נושאים שמתאימים לחדר משותף, כך שהחדר לא ירגיש
            קטן מדי לגדול/ה ולא גדול מדי לקטן/ה. בסוף תתקבל חבילת עיצוב אחת לחדר המשותף.
          </p>
        </div>
      ) : (
        <>
          <p className="mb-1 text-center text-[#7E7469]" data-site-text="questionnaire.theme.subtitle" contentEditable={editing} suppressContentEditableWarning onBlur={e=>{if(editing && e.currentTarget.innerText!==subtitle) setPendingText('questionnaire.theme.subtitle',e.currentTarget.innerText,subtitleTemplate)}}>{editing ? subtitle : displaySubtitle}</p>
          <BrandDivider className="mt-2 mb-6" />
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        {themes.map((theme) => {
          const isSelected = themeHasName(theme, value)
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onChange(theme.name)}
              aria-pressed={isSelected}
              className={`relative flex aspect-square min-w-0 flex-col items-center justify-center gap-3 rounded-none border px-2 text-center transition-colors ${
                isSelected
                  ? 'border-[#7F5E40] bg-[#F2EDE8]'
                  : 'border-[#DEDAD5] bg-white hover:border-[#B6A28E]'
              }`}
            >
              <span className={`flex aspect-square w-[50%] shrink-0 items-center justify-center rounded-full ${isSelected ? 'bg-[#E5DBD0]' : 'bg-[#F1EEEA]'}`}><ThemeGlyph themeId={theme.id} /></span>
              <span className="text-[15px] text-[#4A4540]">{theme.name}</span>
              {isBought?.(theme) && <span className="absolute inset-x-1 bottom-1 text-[10px] text-[#8A6A52]">כבר עיצבתם בנושא הזה</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function scaleTitle(label: string) {
  return label.replace(/[\s\uFE0F]*\p{Extended_Pictographic}\uFE0F?/gu, '').trim()
}

type PreviewSwatch = { hex: string; name: string }

// Keep the purchased palette intact: normalize only its questionnaire preview to five tiles.
function fivePreviewSwatches(swatches: PreviewSwatch[]): PreviewSwatch[] {
  if (!swatches.length || swatches.length === 5) return swatches
  if (swatches.length > 5) {
    return Array.from({ length: 5 }, (_, i) => swatches[Math.round(i * (swatches.length - 1) / 4)])
  }
  const rgb = (hex: string) => {
    const raw = hex.replace(/^#/, '')
    const full = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw
    return /^[0-9a-f]{6}$/i.test(full) ? [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)) : null
  }
  const preview = [...swatches]
  while (preview.length < 5) {
    let best = 0
    let distance = -1
    for (let i = 0; i < preview.length - 1; i++) {
      const a = rgb(preview[i].hex), b = rgb(preview[i + 1].hex)
      if (!a || !b) continue
      const d = a.reduce((sum, channel, j) => sum + (channel - b[j]) ** 2, 0)
      if (d > distance) { best = i; distance = d }
    }
    const a = rgb(preview[best].hex), b = rgb(preview[best + 1]?.hex ?? preview[best].hex)
    const hex = a && b ? '#' + a.map((channel, j) => Math.round((channel + b[j]) / 2).toString(16).padStart(2, '0')).join('') : preview[best].hex
    preview.splice(best + 1, 0, { hex, name: 'גוון ביניים להמחשה' })
  }
  return preview
}

function ColorPalettePreview({ swatches }: { swatches: PreviewSwatch[] }) {
  return (
    <div className="grid h-[clamp(48px,14.5vw,76px)] w-full grid-cols-5 overflow-hidden" dir="ltr">
      {fivePreviewSwatches(swatches).map((swatch, index) => (
        <div key={`${swatch.hex}-${index}`} className="min-w-0 flex-1 border-r border-white/75 last:border-r-0" style={{ backgroundColor: swatch.hex }} title={swatch.name} />
      ))}
    </div>
  )
}

function ColorPicker({
  gender, age, theme, value, room, onChange,
}: {
  gender: CatalogGender
  age: number
  theme: string
  value: string
  room: QuestionnaireRoom
  onChange: (colorPreference: string) => void
}) {
  const { colorScales } = useData()
  const options = getQuestionnaireOptionsForScales(
    filterColorScalesForChild(colorScales, gender, age, theme),
  )

  return (
    <section dir="rtl" className="font-[Heebo] text-[#493126]">
      <h2 className="mx-auto flex items-center justify-center gap-3 text-center text-[27px] font-medium leading-[1.35] tracking-[-0.5px] text-[#795633] sm:gap-5 sm:text-[32px]">
        <Sparkle className="h-4 w-4 shrink-0 text-[#795633]" />
        <span className="min-w-0 [text-wrap:balance]">בחרי את סקלת הגוונים<span className="block">{roomPhrase(room, 'le')}</span></span>
        <Sparkle className="h-4 w-4 shrink-0 text-[#795633]" />
      </h2>
      <p className="mt-4 text-center text-[18px] font-light leading-relaxed sm:text-xl">איזו אווירה תרצי ליצור בחדר?</p>
      <div role="group" aria-label="בחירת סקאלת גוונים" className="mx-auto mt-7 flex max-w-[430px] flex-col gap-5 px-2 sm:gap-6">
        {options.map((pref) => {
          const isSelected = value === pref.name
          return (
            <button
              key={pref.scaleId}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(pref.name)}
              className="grid w-full grid-cols-[24px_minmax(0,1fr)] items-center gap-x-4 gap-y-1 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#795633] sm:gap-x-6"
            >
              <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center justify-self-center rounded-full border-[1.5px] ${isSelected ? 'border-[#5F3B20]' : 'border-[#A89C8E]'}`}>
                {isSelected && <span className="h-3 w-3 rounded-full bg-[#5F3B20]" />}
              </span>
              <ColorPalettePreview swatches={pref.swatches} />
              <span className="col-start-2 text-[18px] font-normal leading-snug [text-wrap:balance] sm:text-xl">{scaleTitle(pref.name)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function WallDesignPicker({
  value,
  room,
  onChange,
}: {
  value: string
  room: QuestionnaireRoom
  onChange: (wallDesignOption: string) => void
}) {
  const options = [
    {
      value: 'covering',
      title: 'חיפוי קיר דקורטיבי',
      text: 'פתרון מעוצב ללא לכלוך של צבע, עם אפשרות להסרה בקלות.',
      image: '/assets/wall-panel-v5.jpg',
      imageKey: 'questionnaire.wallCoveringImg',
      icon: <PanelIcon />,
    },
    {
      value: 'paint',
      title: 'קיר מרכזי בצביעה',
      text: 'צביעת קיר אחד – עבודה פשוטה יחסית. בסיס על-זמני שמתאים לכל גיל.',
      image: '/assets/wall-paint-v4.jpg',
      imageKey: 'questionnaire.wallPaintImg',
      icon: <PaintRoller className="h-12 w-12" strokeWidth={1} />,
    },
  ]

  return (
    <div>
      <h2 className="mb-1 text-center text-[1.5rem] leading-snug font-normal text-[#3C3834] sm:text-[2.1rem]">
        איך תרצו לעצב את הקיר המרכזי
        <br />
        {roomPhrase(room, 'be')}?
      </h2>
      <p className="mb-1 text-center text-sm text-[#7E7469]">בחר/י את האופציה המתאימה {roomPhrase(room, 'le')}</p>
      <BrandDivider className="mt-1 mb-4 sm:mb-5" />
      <p className="mx-auto mb-3 flex max-w-xl items-center justify-center gap-1.5 rounded-full bg-[#EFEAE3] px-3 py-1.5 text-center text-[12px] leading-5 text-[#5A544E] sm:mb-5 sm:text-[13px]" data-wall-note>
        <Info className="h-3.5 w-3.5 shrink-0 text-[#8B7340]" strokeWidth={1.6} />
        ההדמיות נועדו להמחשת סוג הקיר המרכזי בלבד ואינן משקפות את עיצוב החדר עצמו
      </p>
      <div className="grid grid-cols-2 gap-3 sm:gap-5" data-wall-options>
        {options.map((option) => {
          const isSelected = value === option.value
          return (
            <div
              key={option.value}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onChange(option.value)
                }
              }}
              className={`cursor-pointer overflow-hidden rounded-[2px] border bg-white text-right transition-all ${
                isSelected
                  ? 'border-[#C9B5A3] shadow-[0_6px_20px_rgba(168,138,114,0.2)] ring-1 ring-[#C9B5A3]'
                  : 'border-[#E3DBD2] hover:border-[#D4C4B0]'
              }`}
            >
              <EditableImage k={option.imageKey} src={option.image} alt={option.title} className="aspect-[4/3] w-full object-cover sm:aspect-[16/9]" />
              <div className="flex items-start justify-between gap-3 px-3 py-3 sm:px-4 sm:py-4">
                <div>
                  <h3 className="mb-1 flex items-center gap-1.5 text-[15px] leading-snug font-medium text-[#3C3834] sm:mb-1.5 sm:gap-2 sm:text-xl">
                    {option.title}
                    {isSelected && <Sparkle className="h-3 w-3 shrink-0 text-[#8B6A3E]" />}
                  </h3>
                  <p className="text-[12px] leading-5 text-[#5A544E] sm:text-[13px] sm:leading-6">{option.text}</p>
                </div>
                <span className="hidden shrink-0 text-[#C2A893] sm:block">{option.icon}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PanelIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth="1">
      <rect x="6" y="6" width="28" height="28" rx="1" />
      <path d="M6 9h28M6 31h28M12 9v22M18 9v22M24 9v22M30 9v22" />
    </svg>
  )
}

const STEP_LABELS: Record<string, string> = {
  rooms: 'LET’S GET STARTED',
  child: 'A LITTLE ABOUT THEM',
  'design-gender': 'DESIGN DIRECTION',
  'design-age': 'DESIGN BY AGE',
  theme: 'CHOOSE A THEME',
  color: 'פלטת גוונים',
  wall: 'THE FEATURE WALL',
}

export function QuestionnairePage() {
  const navigate = useNavigate()
  const { colorScales } = useData()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  // Admin › טקסטים באתר opens the wall step directly, with a sample room, to replace its images.
  const themePreview = searchParams.get('editTheme') === '1'
  const wallPreview = searchParams.get('editWall') === '1'
  const editorPreview = wallPreview || themePreview
  const [stepIndex, setStepIndex] = useState(() =>
    themePreview ? 3 : wallPreview ? 5 : searchParams.get('roomId') ? 0 : restoreRooms()?.stepIndex ?? 0,
  )

  // "New design for these rooms": start from each room's children (ages updated since purchase).
  const redesignRoomIds = (searchParams.get('roomId') || '').split(',').filter(Boolean)
  const redesignEntries = redesignRoomIds.flatMap((roomId) => {
    const entry = [...(user?.children || [])]
      .filter((child) => child.roomId === roomId && !child.archivedAt && child.roomChildren?.length)
      .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))[0]
    return entry ? [entry] : []
  })
  const roomsFromEntries = (entries: typeof redesignEntries): QuestionnaireRoom[] =>
    entries.map((entry) => {
      const years = Math.floor(getYearsSincePurchase(entry.purchaseDate))
      return normalizeRoom({
        ...emptyRoom(),
        roomId: entry.roomId,
        children: (entry.roomChildren ?? []).map((child) => ({
          name: child.name,
          gender: (['boy', 'girl', 'unisex'].includes(child.gender) ? child.gender : '') as RoomChild['gender'],
          age: Math.min(18, child.age + years),
        })),
      })
    })
  // A tab that was reloaded (by the visitor or by the phone) continues from the saved answers.
  const [resumed] = useState(() => (redesignRoomIds.length || editorPreview ? null : restoreRooms()))
  const [rooms, setRooms] = useState<QuestionnaireRoom[]>(() =>
    editorPreview
      ? [normalizeRoom({ ...emptyRoom(), children: [{ name: 'נועה', gender: 'girl', age: 5 }], designGender: 'girl' })]
      : redesignEntries.length
        ? roomsFromEntries(redesignEntries)
        : resumed
          ? resumed.rooms
          : [emptyRoom()],
  )

  // Opened directly (e.g. after a refresh) the account may load after the first render:
  // fill the rooms being redesigned once it arrives, unless the family already started typing.
  const filledFromAccount = useRef(redesignEntries.length > 0)
  useEffect(() => {
    if (filledFromAccount.current || redesignEntries.length === 0) return
    filledFromAccount.current = true
    setRooms((current) => (current.length === 1 && current[0].children.every((c) => !c.name.trim()) ? roomsFromEntries(redesignEntries) : current))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redesignEntries.length])

  const trackedStart = useRef(false)
  useEffect(() => {
    if (trackedStart.current) return
    trackedStart.current = true
    if (!resumed && !editorPreview) trackQuestionnaire('start')
  }, [])

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'השאלון | PETITE DREAMS'
    return () => {
      document.title = previousTitle
    }
  }, [])

  const steps = buildQuestionnaireSteps(rooms)
  const safeIndex = Math.min(stepIndex, steps.length - 1)
  const current = steps[safeIndex]

  useEffect(() => {
    if (safeIndex > 0 && !editorPreview) trackQuestionnaire('step', { stepKind: current.kind, stepIndex: safeIndex })
  }, [safeIndex, current.kind])
  const stepNumber = safeIndex + 1

  const completed = useRef(false)
  useEffect(() => {
    if (redesignRoomIds.length === 0 && !completed.current && !editorPreview) saveQuestionnaireProgress(rooms, safeIndex)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms, safeIndex])

  const updateRoom = (roomIndex: number, recipe: (room: QuestionnaireRoom) => QuestionnaireRoom) => {
    setRooms((currentRooms) =>
      currentRooms.map((room, index) => (index === roomIndex ? recipe(room) : room)),
    )
  }

  const updateChild = (roomIndex: number, childIndex: number, partial: Partial<RoomChild>) => {
    updateRoom(roomIndex, (room) =>
      normalizeRoom({
        ...room,
        children: room.children.map((child, index) =>
          index === childIndex ? { ...child, ...partial } : child,
        ),
      }),
    )
  }

  const colorStillValid = (room: QuestionnaireRoom, theme: string) => {
    if (!theme || !room.colorPreference) return false
    const profile = roomDesignProfile(room)
    const options = getQuestionnaireOptionsForScales(
      filterColorScalesForChild(colorScales, profile.gender, profile.age, theme),
    )
    return options.some((option) => option.name === room.colorPreference)
  }

  const applyTheme = (roomIndex: number, theme: string) => {
    updateRoom(roomIndex, (room) => ({
      ...room,
      theme,
      colorPreference: colorStillValid(room, theme) ? room.colorPreference : '',
    }))
  }

  const canProceed = () => {
    if (current.kind === 'rooms') {
      return rooms.every(
        (room) =>
          room.children.length > 0 && room.children.every((child) => child.name.trim() !== ''),
      )
    }
    if (current.kind === 'child') {
      return rooms[current.roomIndex]?.children[current.childIndex]?.gender !== ''
    }
    if (current.kind === 'design-gender') return rooms[current.roomIndex]?.designGender !== ''
    if (current.kind === 'design-age') return rooms[current.roomIndex]?.ageChoice !== null
    if (current.kind === 'theme') return rooms[current.roomIndex]?.theme !== ''
    if (current.kind === 'color') return rooms[current.roomIndex]?.colorPreference !== ''
    return rooms[current.roomIndex]?.wallDesignOption !== ''
  }

  const handleNext = () => {
    if (safeIndex < steps.length - 1) {
      setStepIndex(safeIndex + 1)
      window.scrollTo(0, 0)
      return
    }
    trackQuestionnaire('complete', {
      rooms: rooms.map((room) => ({
        theme: room.theme,
        colorPreference: room.colorPreference,
        ...roomOrderMeta(room),
        children: room.children.map((child) => ({ age: child.age, gender: child.gender })),
      })),
    })
    clearQuestionnaireProgress()
    completed.current = true
    const queryParams = new URLSearchParams({ rooms: JSON.stringify(rooms) })
    window.scrollTo(0, 0)
    navigate(`/preview/recommended?${queryParams.toString()}`)
  }

  const handleBack = () => {
    if (safeIndex > 0) {
      setStepIndex(safeIndex - 1)
      window.scrollTo(0, 0)
    }
  }

  const pad = (value: number) => String(value).padStart(2, '0')
  const wide = current.kind === 'wall'
  const colorStep = current.kind === 'color'
  const directionStep = current.kind === 'design-gender'
  const childStep = current.kind === 'child'
  const roomsStep = current.kind === 'rooms'

  return (
    <div className={`min-h-screen ${roomsStep ? 'bg-white' : colorStep ? 'bg-[#F9F5EF]' : directionStep ? 'bg-[#FAF7F5]' : current.kind === 'theme' ? 'bg-[#F6F5F3]' : 'bg-[#F8F6F2]'}`}>
      <Header />

      <div className={`mx-auto px-4 pb-8 sm:px-6 ${roomsStep ? 'max-w-xl pt-2 font-[Heebo] sm:pt-5' : colorStep || directionStep ? 'max-w-xl pt-5 font-[Heebo]' : childStep ? 'max-w-[340px] pt-4' : `pt-3 sm:py-12 ${wide ? 'max-w-5xl' : 'max-w-xl'}`}`}>
        {!childStep && !roomsStep && (
          <>
            <div dir={directionStep ? "rtl" : undefined} className={colorStep ? "mx-auto mb-3 flex max-w-[430px] gap-1.5 px-2" : directionStep ? "mx-auto mb-6 flex w-[95%] gap-2 px-1" : "mb-4 flex gap-2 px-1"} data-progress={`${stepNumber}/${steps.length}`} aria-label={`שלב ${stepNumber} מתוך ${steps.length}`}>
              {steps.map((item, index) => (
                <span
                  key={`${item.kind}-${index}`}
                  className={`h-[3px] flex-1 ${colorStep ? 'rounded-full' : ''} ${(colorStep ? index === safeIndex : index <= safeIndex) ? 'bg-[#7F5E40]' : colorStep ? 'bg-[#D8CFC3]' : 'bg-[#E3D9CE]'}`}
                />
              ))}
            </div>
          </>
        )}

        {redesignEntries.length > 0 && rooms.some((room) => room.roomId) && current.kind === 'rooms' && (
          <p className="mb-3 bg-[#F1EEEA] px-4 py-3 text-center text-sm leading-6 text-[#6F6A64]">
            עיצוב חדש{' '}
            {redesignEntries.length === 1 ? 'לחדר' : 'לחדרים'} של{' '}
            {redesignEntries.map((entry) => formatRoomNames(entry.roomChildren ?? [])).join(' ושל ')}, עם 20% הנחה על
            כל חדר. אחרי הרכישה החבילה הנוכחית תעבור לארכיון באזור האישי, וכל התוכן שלה יישאר זמין לצפייה.
          </p>
        )}

        <div className={roomsStep ? 'py-1 sm:py-2' : colorStep || directionStep ? 'py-2' : childStep ? 'px-2 py-5' : 'px-1 py-5 sm:px-4'}>
          {roomsStep ? <p dir="ltr" className="mb-3 text-center text-[13px] font-normal tracking-[.22em] text-[#302722] sm:mb-6">01 | LET’S GET STARTED</p> : colorStep ? <p dir="ltr" className="mb-5 text-center text-[13px] tracking-[.23em] text-[#493126]">{pad(stepNumber)} | <span dir="rtl">פלטת גוונים</span></p> : directionStep ? <p dir="ltr" className="mb-6 text-center text-[13px] tracking-[.28em] text-[#302722]">{pad(stepNumber)} | DESIGN DIRECTION</p> : current.kind === 'theme' ? <p dir="ltr" className="mb-3 text-center text-[10.5px] uppercase tracking-[0.28em] text-[#7E7469]">{pad(stepNumber)} | <EditableText k="questionnaire.theme.label">CHOOSE A THEME</EditableText></p> : <SectionLabel className="mb-3 text-center">{`${pad(stepNumber)} | ${STEP_LABELS[current.kind] ?? 'YOUR DESIGN'}`}</SectionLabel>}
          <ErrorBoundary resetKey={`${safeIndex}`} where={() => ({ stepKind: current.kind, stepIndex: safeIndex })}>
          {current.kind === 'rooms' && (
            <RoomsStep
              rooms={rooms}
              onChange={(next) => setRooms(next.map((room) => normalizeRoom(room)))}
            />
          )}

          {current.kind === 'child' && (
            <ChildStep
              child={rooms[current.roomIndex].children[current.childIndex]}
              onChange={(partial) => updateChild(current.roomIndex, current.childIndex, partial)}
            />
          )}

          {current.kind === 'design-gender' && (
            <DesignGenderStep
              room={rooms[current.roomIndex]}
              value={rooms[current.roomIndex].designGender}
              onChange={(designGender) =>
                updateRoom(current.roomIndex, (room) => normalizeRoom({ ...room, designGender }))
              }
            />
          )}

          {current.kind === 'design-age' && (
            <DesignAgeStep
              room={rooms[current.roomIndex]}
              onChange={(ageChoice) =>
                updateRoom(current.roomIndex, (room) => normalizeRoom({ ...room, ageChoice }))
              }
            />
          )}

          {current.kind === 'theme' && (
            <ThemePicker
              title={themeTitle(rooms[current.roomIndex])}
              names={formatRoomNames(rooms[current.roomIndex].children)}
              crossAge={isCrossAgeRoom(rooms[current.roomIndex])}
              gender={roomDesignProfile(rooms[current.roomIndex]).gender}
              age={roomDesignProfile(rooms[current.roomIndex]).age}
              value={rooms[current.roomIndex].theme}
              onChange={(theme) => applyTheme(current.roomIndex, theme)}
              isBought={
                rooms[current.roomIndex].roomId
                  ? (theme) => themeBought(user?.children ?? [], theme, rooms[current.roomIndex].roomId)
                  : undefined
              }
            />
          )}

          {current.kind === 'color' && rooms[current.roomIndex].theme !== '' && (
            <ColorPicker
              gender={roomDesignProfile(rooms[current.roomIndex]).gender}
              age={roomDesignProfile(rooms[current.roomIndex]).age}
              theme={rooms[current.roomIndex].theme}
              room={rooms[current.roomIndex]}
              value={rooms[current.roomIndex].colorPreference}
              onChange={(colorPreference) =>
                updateRoom(current.roomIndex, (room) => ({ ...room, colorPreference }))
              }
            />
          )}

          {current.kind === 'wall' && (
            <WallDesignPicker
              room={rooms[current.roomIndex]}
              value={rooms[current.roomIndex].wallDesignOption}
              onChange={(wallDesignOption) =>
                updateRoom(current.roomIndex, (room) => ({ ...room, wallDesignOption }))
              }
            />
          )}

          </ErrorBoundary>
          {roomsStep ? <section dir="rtl" className="-mx-4 mt-4 bg-[#F2EAE5] px-4 pb-4 pt-3 text-center sm:mx-0 sm:mt-9 sm:px-5 sm:pb-8 sm:pt-6">
            <h2 className="text-[21px] font-medium leading-[1.35] text-[#302722] [text-wrap:balance]">כבר עיצבתם איתנו והילדים גדלו?</h2>
            <Link to="/account" className="mt-1 inline-block text-[17px] font-light leading-relaxed text-[#302722] underline underline-offset-4">הטבה לעיצוב מחדש דרך האזור האישי</Link>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:mt-10">
              <Link to="/" className="flex min-h-[48px] items-center justify-center border border-[#57483f] px-2 py-2 text-[21px] font-light text-[#302722]">לדף הבית</Link>
              <button type="button" onClick={handleNext} disabled={!canProceed()} className="flex min-h-[48px] items-center justify-center gap-3 border border-[#79533e] bg-[#79533e] px-2 py-2 text-[21px] font-light text-white disabled:opacity-70">המשך <ArrowLeft className="h-5 w-5" /></button>
            </div>
          </section> : colorStep ? <div dir="rtl" className="mt-9 grid grid-cols-2 gap-4 sm:gap-6">
            <button type="button" onClick={handleBack} className="flex min-h-[46px] items-center justify-center border border-[#795633] px-3 py-2 text-[19px] font-light text-[#795633]">חזרה</button>
            <button type="button" onClick={handleNext} disabled={!canProceed()} className="flex min-h-[46px] items-center justify-center gap-3 border border-[#89613D] bg-[#89613D] px-3 py-2 text-[19px] font-light text-white disabled:opacity-60">המשך <ArrowLeft className="h-5 w-5" /></button>
          </div> : directionStep ? <div dir="rtl" className="mt-12 flex items-center justify-between gap-4 px-1 sm:mt-16">
            <button type="button" onClick={handleBack} className="flex min-h-[46px] w-[27%] items-center justify-center border border-[#302722] px-2 py-2 text-[18px] font-light text-[#302722]">חזרה</button>
            <button type="button" onClick={handleNext} disabled={!canProceed()} className="flex min-h-[46px] w-[42%] items-center justify-center gap-3 bg-[#946438] px-2 py-2 text-[18px] font-light text-white disabled:opacity-60">המשך <ArrowLeft className="h-5 w-5" /></button>
          </div> : <div dir="rtl" className={`${childStep ? 'mt-6' : 'mt-8'} flex items-center justify-between`}>
            <button
              type="button"
              onClick={handleBack}
              disabled={safeIndex === 0}
              className={`border px-5 py-2.5 text-[15px] ${safeIndex === 0 ? 'cursor-not-allowed border-[#E3DED4] text-[#C5C5C5]' : 'border-[#3C3834] bg-white/60 text-[#3C3834] hover:bg-white'}`}
            >
              חזרה
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={!canProceed()}
              className={`inline-flex items-center gap-2 px-7 py-2.5 text-[15px] transition-colors ${
                canProceed()
                  ? 'bg-[#7F5E40] text-white hover:bg-[#6F5236]'
                  : 'cursor-not-allowed bg-[#E3DED4] text-[#9C9488]'
              }`}
            >
              {safeIndex === steps.length - 1 ? 'סיום' : 'המשך'}
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>}
                  </div>
              </div>
            </div>
  )
}

function ChoiceRadio({ selected }: { selected: boolean }) {
  return (
    <span
      className={`h-5 w-5 shrink-0 rounded-full border ${
        selected ? 'border-[#C4A574] bg-[#C4A574]' : 'border-[#D5CBBF] bg-white'
      }`}
    />
  )
}

function childAgeLabel(child: RoomChild) {
  const who = child.gender === 'girl' ? 'בת' : 'בן'
  if (child.age === 0) return `${who} עד שנה`
  if (child.age === 1) return `${who} שנה`
  if (child.age === 2) return `${who} שנתיים`
  return `${who} ${child.age}`
}

function DesignGenderStep({
  room,
  value,
  onChange,
}: {
  room: QuestionnaireRoom
  value: CatalogGender | ''
  onChange: (gender: CatalogGender) => void
}) {
  const options: { value: CatalogGender; label: string; hint?: string; icon: (p: { className?: string }) => React.ReactElement }[] = [
    { value: 'boy', label: 'חדר לבן', icon: BoyIcon },
    { value: 'girl', label: 'חדר לבת', icon: GirlIcon },
    { value: 'unisex', label: 'חדר ניטרלי', hint: '(מתאים לבנים ולבנות)', icon: SiblingsIcon },
  ]

  return (
    <section dir="rtl" className="font-[Heebo] text-[#25211e]">
      <h2 className="text-center text-[clamp(24px,6vw,34px)] font-normal leading-[1.35] tracking-[-0.5px] [text-wrap:balance]">
        איך נעצב את {roomPhrase(room)}?
      </h2>
      <p className="mx-auto mt-3 text-center text-[15px] font-light leading-relaxed text-[#77716c] sm:text-lg [text-wrap:balance]">
        נושאי העיצוב והגוונים יותאמו לבחירה שלכם.
      </p>
      <div className="mx-auto mb-7 mt-5 flex w-[48%] max-w-[240px] items-center gap-3 sm:mb-10 sm:mt-6" aria-hidden="true">
        <span className="h-px flex-1 bg-[#8e847c]" />
        <Sparkle className="h-5 w-5 shrink-0 text-[#946438]" />
        <span className="h-px flex-1 bg-[#8e847c]" />
      </div>
      <div role="group" aria-label="בחירת כיוון העיצוב" className="grid grid-cols-3 gap-2 sm:gap-3">
        {options.map((option) => {
          const selected = value === option.value
          const Icon = option.icon
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`flex min-w-0 flex-col items-center border px-1.5 pb-3 pt-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B633C] sm:px-3 sm:pb-5 sm:pt-4 ${selected ? 'border-[#8B633C] bg-[#F8F1E8]' : 'border-[#D9D3D0] bg-white'}`}
            >
              <span className={`flex aspect-square w-[60%] max-w-[88px] items-center justify-center rounded-full ${selected ? 'bg-[#F1E4D9]' : 'bg-[#F7F2EB]'}`}>
                <Icon className={`h-[48%] w-[48%] ${selected ? 'text-[#946438]' : 'text-[#9B8874]'}`} />
              </span>
              <span className="mt-2 text-[clamp(14px,3.7vw,22px)] font-normal leading-snug [text-wrap:balance]">{option.label}</span>
              <span className="mt-1 min-h-[2.5em] text-[clamp(10px,2.5vw,13px)] leading-tight text-[#77716c]">{option.hint || ''}</span>
              <span aria-hidden="true" className="mt-auto flex h-[19px] w-[19px] items-center justify-center rounded-full border border-[#946438] sm:h-6 sm:w-6">
                {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#946438] sm:h-3 sm:w-3" />}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function DesignAgeStep({
  room,
  onChange,
}: {
  room: QuestionnaireRoom
  onChange: (choice: AgeChoice) => void
}) {
  const selectedKey = room.ageChoice?.type === 'child' ? `child-${room.ageChoice.childIndex}` : ''

  return (
            <div>
      <h2 className="mb-3 text-center text-[1.85rem] leading-tight font-normal text-[#3C3834]">
        לפי איזה גיל תרצו לבחור
        <br />
        את נושא העיצוב
        <br />
        {roomPhrase(room, 'le')}?
              </h2>
      <p className="mb-1 text-center text-sm leading-6 text-[#7E7469]">
        כשאתם בגילאים שונים חולקים חדר, תוכלו
        <br />
        לבחור את נושא העיצוב לפי גילו של אחד מהם
        .
      </p>
      <BrandDivider className="mt-1 mb-6" />
      <div className="flex flex-col gap-3">
        {room.children.map((child, index) => {
          const key = `child-${index}`
          const selected = selectedKey === key
          return (
                  <button
              key={key}
                    type="button"
              onClick={() => onChange({ type: 'child', childIndex: index })}
              className={`flex w-full items-center justify-between rounded-[2px] border px-4 py-3.5 transition-colors ${
                selected ? 'border-[#E7D9C8] bg-[#F8F3EC]' : 'border-[#E7E1D8] bg-white'
              }`}
            >
              <span className="text-[#3C3834]">
                לפי {child.name}, {childAgeLabel(child)}
              </span>
              <ChoiceRadio selected={selected} />
                  </button>
          )
        })}
              </div>
            </div>
  )
}

function themeTitle(room: QuestionnaireRoom) {
  const named = room.children.filter((child) => child.name.trim())
  if (isCrossAgeRoom(room)) return `נושאים חוצי גילאים לחדר של ${formatRoomNames(named)}`
  if (named.length === 1) {
    const child = named[0]
    const verb =
      room.designGender === 'girl' ? 'אוהבת' : room.designGender === 'boy' ? 'אוהב' : 'אוהב/ת'
    return `איזה נושא ${child.name} ${verb}?`
  }
  const verb = named.every((child) => child.gender === 'girl') ? 'אוהבות' : 'אוהבים'
  return `איזה נושא אחד ${formatRoomNames(named)} ${verb}?`
}

const roomOrdinals = ['הראשון', 'השני', 'השלישי', 'הרביעי', 'החמישי', 'השישי', 'השביעי', 'השמיני', 'התשיעי', 'העשירי']

function roomDesignLabel(index: number) {
  const ordinal = roomOrdinals[index] ?? `ה-${index + 1}`
  return `החדר ${ordinal} שתרצו לעצב`
}

/** Saved answers from this tab, used only when they are complete and valid. */
function restoreRooms(): { rooms: QuestionnaireRoom[]; stepIndex: number } | null {
  const saved = loadQuestionnaireProgress<QuestionnaireRoom>()
  if (!saved) return null
  try {
    const rooms = saved.rooms.map((room) => {
      const children = room?.children
      if (!Array.isArray(children) || !children.length) throw new Error('bad room')
      if (!children.every((child) => child && typeof child.name === 'string' && Number.isFinite(child.age))) throw new Error('bad child')
      return normalizeRoom({ ...emptyRoom(), ...room })
    })
    return { rooms, stepIndex: Math.max(0, saved.stepIndex) }
  } catch {
    clearQuestionnaireProgress()
    return null
  }
}

function roomPhrase(room: QuestionnaireRoom, prefix: 'et' | 'le' | 'be' = 'et') {
  const label = formatRoomNames(room.children)
  if (label === 'החדר') {
    if (prefix === 'le') return 'לחדר'
    if (prefix === 'be') return 'בחדר'
    return 'החדר'
  }
  if (prefix === 'le') return `לחדר של ${label}`
  if (prefix === 'be') return `בחדר של ${label}`
  return `החדר של ${label}`
}

const MAX_ROOMS = 5

function RoomsStep({
  rooms,
  onChange,
}: {
  rooms: QuestionnaireRoom[]
  onChange: (rooms: QuestionnaireRoom[]) => void
}) {
  const update = (recipe: (rooms: QuestionnaireRoom[]) => QuestionnaireRoom[]) => onChange(recipe(rooms))

  const setRoomCount = (count: number) => {
    const next = Math.max(1, Math.min(MAX_ROOMS, count))
    if (next === rooms.length) return
    if (next > rooms.length) {
      update((list) => [...list, ...Array.from({ length: next - list.length }, () => emptyRoom())])
      return
    }
    update((list) => list.slice(0, next))
  }

  return (
            <div>
      <h2 dir="rtl" className="mx-auto flex items-center justify-center gap-3 text-center font-[Heebo] text-[27px] font-light leading-[1.35] tracking-[-0.5px] text-[#302722] sm:text-[32px]">
        <Sparkle className="h-4 w-4 shrink-0 text-[#8B6A3E]" />
        <span className="[text-wrap:balance]">למי מעצבים את החדר?</span>
        <Sparkle className="h-4 w-4 shrink-0 text-[#8B6A3E]" />
      </h2>
      <p className="mt-1.5 text-center text-[15px] leading-snug sm:mt-3 sm:leading-relaxed text-[#3C3834] sm:text-[17px]">בואו נכיר קצת את הילדים ואת החדרים שלהם.</p>
      <div className="mx-auto my-3 h-px sm:my-5 w-4/5 bg-[#9b887b]" aria-hidden="true" />

      <div className="mb-3 text-center sm:mb-5">
        <p className="text-[23px] leading-[1.35] font-light text-[#302722]">כמה חדרים תרצו לעצב?</p>
        <div className="mt-2 flex items-center justify-center gap-5 sm:mt-4 sm:gap-8" dir="ltr">
          <button
            type="button"
            aria-label="הורדת חדר"
            disabled={rooms.length <= 1}
            onClick={() => setRoomCount(rooms.length - 1)}
            className={`flex h-[48px] w-[54px] sm:h-[62px] sm:w-[66px] items-center justify-center border bg-white ${
              rooms.length <= 1
                ? 'cursor-not-allowed border-[#DED6CF] text-[#302722]'
                : 'border-[#DED6CF] text-[#302722] hover:bg-[#F6F2EE]'
            }`}
          >
            <Minus className="h-6 w-6" strokeWidth={2} />
          </button>
          <span className="min-w-14 text-center text-[44px] leading-none sm:text-[56px] font-light text-[#302722]">
            {rooms.length}
          </span>
          <button
            type="button"
            aria-label="הוספת חדר"
            disabled={rooms.length >= MAX_ROOMS}
            onClick={() => setRoomCount(rooms.length + 1)}
            className={`flex h-[48px] w-[54px] sm:h-[62px] sm:w-[66px] items-center justify-center border bg-white ${
              rooms.length >= MAX_ROOMS
                ? 'cursor-not-allowed border-[#DED6CF] text-[#302722]'
                : 'border-[#DED6CF] text-[#302722] hover:bg-[#F6F2EE]'
            }`}
          >
            <Plus className="h-6 w-6" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div data-sibling-banner className="bg-[#F2EAE5] px-2 py-1.5 text-center text-[17px] leading-6 sm:py-2.5 text-[#302722]">
        <strong className="font-bold">20% הנחה</strong> על כל חדר נוסף
      </div>
      <div className="mx-auto my-3 h-px sm:my-5 w-[72%] bg-[#9b887b]" aria-hidden="true" />

      <div className="space-y-3 sm:space-y-4">
        {rooms.map((room, roomIndex) => (
          <div key={roomIndex} className={roomIndex > 0 ? 'border-t border-[#E3D9CE] pt-3 sm:pt-5' : ''}>
            <h3 className="mb-2 text-center text-[23px] sm:mb-4 font-light leading-[1.35] text-[#302722]">{roomDesignLabel(roomIndex)}</h3>
            <div className="space-y-2">
              {room.children.map((child, childIndex) => (
                <div key={childIndex} className="relative flex items-center gap-1">
                  {(room.children.length > 1 || rooms.length > 1) && (
                  <button
                    type="button"
                    aria-label={
                      room.children.length === 1 && rooms.length > 1
                        ? `הסרת ${roomDesignLabel(roomIndex)}`
                        : `הסרת ${child.name || 'ילד'}`
                    }
                    onClick={() =>
                      update((list) => {
                        const current = list[roomIndex]
                        const remainingChildren = current.children.filter((_, i) => i !== childIndex)
                        // Last child in an extra room → remove the whole room (and the +/- counter updates).
                        if (remainingChildren.length === 0 && list.length > 1) {
                          return list.filter((_, index) => index !== roomIndex)
                        }
                        return list.map((item, index) => {
                          if (index !== roomIndex) return item
                          return {
                            ...item,
                            children:
                              remainingChildren.length > 0
                                ? remainingChildren
                                : [{ name: '', gender: '', age: 5 }],
                          }
                        })
                      })
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#B7A89A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  )}
                  <input
                    type="text"
                    value={child.name}
                    onChange={(event) =>
                      update((list) =>
                        list.map((item, index) =>
                          index === roomIndex
                            ? {
                                ...item,
                                children: item.children.map((entry, i) =>
                                  i === childIndex ? { ...entry, name: event.target.value } : entry,
                                ),
                              }
                            : item,
                        ),
                      )
                    }
                    placeholder="שם הילד/ה"
                    className="min-w-0 w-full border border-[#A99B90] bg-white py-2 pr-4 pl-12 sm:py-3 text-right text-[16px] placeholder:text-[#302722] focus:ring-2 focus:ring-[#C8B6A6] focus:outline-none"
                  />
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-6 w-6 -translate-y-1/2 text-[#6F5B4B]" strokeWidth={1.4} />
                </div>
              ))}
            </div>
                      <button
                        type="button"
              onClick={() =>
                update((list) =>
                  list.map((item, index) =>
                    index === roomIndex
                      ? { ...item, children: [...item.children, { name: '', gender: '', age: 5 }] }
                      : item,
                  ),
                )
              }
              className="mx-auto mt-2.5 flex min-h-[44px] max-w-full sm:mt-5 items-center justify-center gap-2 border-b border-[#302722] pb-1 text-[17px] text-[#302722]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.8} />
              הוספת ילד נוסף המתגורר בחדר
                      </button>
          </div>
                    ))}
                  </div>

                </div>
              )
}

function ChildStep({
  child,
  onChange,
}: {
  child: RoomChild
  onChange: (partial: Partial<RoomChild>) => void
}) {
  return (
    <div>
      <h2 className="flex items-center justify-center gap-2.5 text-center text-[1.55rem] font-normal tracking-tight text-[#3A342F]">
        <Sparkle className="h-3 w-3 text-[#8B6A3E]" />
        קצת על {child.name}
        <Sparkle className="h-3 w-3 text-[#8B6A3E]" />
      </h2>
      <p className="mt-1.5 text-center text-[14px] text-[#7E7469]">ספרו לנו עוד קצת</p>
      <BrandDivider className="mt-3 mb-1" />

      <p className="mt-7 text-center text-[16px] text-[#3C3834]">בן או בת?</p>
      <div dir="ltr" className="mx-auto mt-3 flex w-fit items-center justify-center gap-3">
        {genderOptions.map((option) => {
          const selected = child.gender === option.value
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange({ gender: option.value })}
              className={`flex h-[112px] w-[86px] flex-col items-center justify-center gap-2 rounded-[2px] border transition-colors ${
                selected
                  ? 'border-[#D2CECA] bg-[#EEECEA] ring-1 ring-[#D2CECA]'
                  : 'border-[#E4DDD4] bg-white hover:border-[#D4C4B0]'
              }`}
            >
              {option.value === 'girl' ? <GirlIcon className="h-7 w-7 text-[#B79E7E]" /> : <BoyIcon className="h-7 w-7 text-[#B79E7E]" />}
              <span className="text-[15px] text-[#4A4540]">{option.label}</span>
            </button>
          )
        })}
      </div>

      <p className="mt-7 text-center text-[16px] text-[#3C3834]">באיזה גיל?</p>
      <div className="mt-1 flex items-center justify-center gap-1.5">
        <span className="text-[40px] leading-none text-[#7E8B74]">{child.age}</span>
        <span className="text-[13px] text-[#A39C94]">
          {child.age === 0 ? 'עד שנה' : child.age === 1 ? 'שנה' : 'שנים'}
        </span>
      </div>
      <div dir="ltr" className="mt-3 px-1">
        <Slider
          value={[child.age]}
          onValueChange={(value) => onChange({ age: value[0] })}
          min={0}
          max={12}
          step={1}
        />
        <div className="mt-2 flex justify-between text-[14px] text-[#8A847C]">
          <span>0</span>
          <span>12</span>
        </div>
      </div>
    </div>
  )
}
