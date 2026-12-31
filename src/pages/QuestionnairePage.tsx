import { ageFromBirthDate, latestEntry, roomKids, waitingKids } from '../utils/rooms'
import { themeHasName, getAgeGroup, catalogAgeForSelection, MAX_CHILD_AGE } from '../data/packageCatalog'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { getYearsSincePurchase } from '../utils/auth'
import { clearQuestionnaireProgress, loadQuestionnaireProgress, saveQuestionnaireProgress, trackQuestionnaire } from '../utils/tracking'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { EditableImage } from '../components/EditableImage'
import { EditableText } from '../components/EditableText'
import { useSiteTexts } from '../data/siteTexts'
import { Atom, Bird, Bone, Car, Cloud, Compass, Crown, Flower2, Gamepad2, Leaf, MoonStar, Mountain, Music, Palette, PawPrint, Rainbow, Rocket, Shell, Ship, Shirt, Sparkles, Tent, Fish, Star, FerrisWheel, TreePine, Trophy, Waves, type LucideIcon } from 'lucide-react'
import { GiftBanner, usePendingGift } from '../components/GiftBanner'
import { PageLoading } from '../components/PageLoading'
import { Header } from '../components/Header'
import { useData } from '../contexts/DataContext'
import { PALETTE_DISPLAY, SWATCH_ENGLISH, displayPaletteHexes, colorScaleDescription, getQuestionnaireOptionsForScales } from '../data/colorScales'
import { filterColorScalesForChild } from '../data/themeColorScales'
import {
  buildQuestionnaireSteps,
  emptyRoom,
  EXTRA_ROOM_DISCOUNT_PERCENT,
  formatRoomNames,
  getQuestionnaireThemesForChild,
  normalizeRoom,
  roomDesignProfile,
  roomOrderMeta,
  isCrossAgeRoom,
  type AgeChoice,
  type CatalogGender,
  type QuestionnaireRoom,
  type QuestionnaireStep,
  type RoomChild,
} from '../utils/questionnaire'
import { themeBought } from '../data/extraPackages'
import type { CatalogTheme } from '../data/packageCatalog'
import '../styles/renewal.css'
import { SignatureSparkle, StageProgress, StepEyebrow, StepNav } from '../components/v11/V11'
import '../styles/v11/s01.css'
import '../styles/v11/s02.css'
import '../styles/v11/s03.css'
import '../styles/v11/s04.css'
import '../styles/v11/s05.css'
import '../styles/palette-v7.css'
import '../styles/v11/overrides.css'

/* The handoff's own line icons for the four themes it shows; the other themes use the closest line icon. */
const HANDOFF_THEME_ICONS: Record<string, ReactNode> = {
  'camping-nature': <path d="M8 43 32 8 56 43H8M27 3l29 40M37 3 8 43M24 43l8-14 8 14" />,
  underwater: (
    <>
      <path d="M15 30Q32 8 54 30Q32 52 15 30L5 18V42Z M39 17Q31 30 39 43M23 20l-4-9h12l6 6M23 40l-4 9h12l6-6" />
      <circle cx="46" cy="27" fill="currentColor" r="1.5" stroke="none" />
    </>
  ),
  'sky-stars': <path d="M32 6 40 23 59 26 45 39 48 58 32 49 16 58 19 39 5 26 24 23Z" />,
  'circus-magic': (
    <>
      <circle cx="32" cy="27" r="20" />
      <circle cx="32" cy="27" r="4" />
      <path d="M32 7v8M32 39v8M12 27h8M44 27h8M18 13l6 6M40 35l6 6M46 13l-6 6M24 35l-6 6M28 32l-9 24h26L36 32" />
    </>
  ),
  'junior-superheroes': (
    <>
      <circle cx="38.7" cy="13.9" r="5.6" />
      <path d="M36.3 19.7 24.5 36.8M34.1 24.5 16.5 18.1M32.5 27.7l5.3 6.9M35.2 21.9c7.5 1.6 13.3 7.5 16.5 16.5-5.9-1-11.2 1-15.5 5.9M24.5 36.8 17.1 51.2M24.5 36.8l8 12.8" />
    </>
  ),
}
HANDOFF_THEME_ICONS.superheroes = HANDOFF_THEME_ICONS['junior-superheroes']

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
  const own = HANDOFF_THEME_ICONS[themeId]
  if (own) return <svg aria-hidden="true" viewBox="0 0 64 64">{own}</svg>
  const Icon = themeIcons[themeId] ?? Sparkles
  return <Icon aria-hidden="true" className="lucide" />
}

/** Which of the five stages a questionnaire step belongs to. */
function stageOf(step: QuestionnaireStep): number {
  if (step.kind === 'rooms') return 1
  if (step.kind === 'child') return 2
  if (step.kind === 'design-gender' || step.kind === 'design-age') return 3
  if (step.kind === 'theme') return 4
  return 5
}

const STAGE_LABELS = ['', 'LET’S GET STARTED', 'A LITTLE ABOUT THEM', 'DESIGN DIRECTION', 'CHOOSE A THEME', 'THE COLOR PALETTE']

/** The common top of a questionnaire screen: progress, eyebrow, title, line, sparkle. */
function StepHead({ stage, label, title, intro, line }: { stage: number; label?: string; title: ReactNode; intro?: ReactNode; line?: boolean }) {
  return (
    <>
      <StageProgress stage={stage} />
      <StepEyebrow number={stage} label={label ?? STAGE_LABELS[stage]} />
      <h1 className="pd-h1">{title}</h1>
      {intro && <p className="pd-support intro">{intro}</p>}
      {line ? <div className="palette-line" aria-hidden="true" /> : <SignatureSparkle />}
    </>
  )
}

/** A V11 screen: the site header, then the handoff page scoped to its screen class. */
function Screen({ screen, children }: { screen: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />
      <GiftBanner />
      <div className={`pd-page ${screen}`} data-screen={screen}>
        <main className="pd-main">{children}</main>
      </div>
    </div>
  )
}

/* ---------- 01 · Start ---------- */

const MAX_ROOMS = 5

function RoomsStep({
  rooms,
  onChange,
  onSubmit,
  onHome,
  onPersonal,
  note,
}: {
  rooms: QuestionnaireRoom[]
  onChange: (rooms: QuestionnaireRoom[]) => void
  onSubmit: () => void
  onHome: () => void
  onPersonal: () => void
  note?: ReactNode
}) {
  const { gift } = usePendingGift()
  const update = (recipe: (rooms: QuestionnaireRoom[]) => QuestionnaireRoom[]) => onChange(recipe(rooms))
  const setName = (roomIndex: number, childIndex: number, name: string) =>
    update((list) =>
      list.map((room, i) =>
        i === roomIndex ? { ...room, children: room.children.map((child, j) => (j === childIndex ? { ...child, name } : child)) } : room,
      ),
    )
  const addChild = (roomIndex: number) =>
    update((list) => list.map((room, i) => (i === roomIndex ? { ...room, children: [...room.children, { name: '', gender: '', age: 5 }] } : room)))
  const removeChild = (roomIndex: number, childIndex: number) =>
    update((list) => list.map((room, i) => (i === roomIndex ? { ...room, children: room.children.filter((_, j) => j !== childIndex) } : room)))
  const removeLastRoom = () => {
    if (rooms.length <= 1) return
    const last = rooms[rooms.length - 1]
    if (last.children.some((child) => child.name.trim()) && !window.confirm('להסיר את החדר האחרון?')) return
    update((list) => list.slice(0, -1))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <>
      <StepHead stage={1} title="למי מעצבים את החדר?" intro="בואו לגלות את חבילת העיצוב שלכם." />
      <h2 className="pd-h2 question">כמה חדרים תרצו לעצב?</h2>
      <p className="intro-note room-note">התאמה והצצה ללא עלות</p>
      <div className="counter">
        <button aria-label="הוספת חדר" id="plus" type="button" disabled={rooms.length >= MAX_ROOMS} onClick={() => update((list) => [...list, emptyRoom()])}>
          +
        </button>
        <output id="count" data-room-count>
          {rooms.length}
        </output>
        <button aria-label="הפחתת חדר" id="minus" type="button" disabled={rooms.length <= 1} onClick={removeLastRoom}>
          −
        </button>
      </div>
      <div className="offer editorial-offer" dir="rtl" data-sibling-banner>
        <strong dir="ltr">{EXTRA_ROOM_DISCOUNT_PERCENT}%</strong>
        <i aria-hidden="true" />
        <span className="offer-copy">
          <b>הנחה על כל חדר נוסף</b>
          <small>בהזמנה זו</small>
        </span>
      </div>
      <form id="roomsForm" onSubmit={submit}>
        <p className="rooms-eyebrow" dir="ltr" lang="en">
          MY ROOMS
        </p>
        {note}
        <div aria-label="פרטי הילדים לפי חדרים" id="rooms">
          {rooms.map((room, roomIndex) => (
            <section className="room" key={roomIndex} data-room={roomIndex}>
              <div className="room-heading">
                <span className="room-index">{String(roomIndex + 1).padStart(2, '0')}</span>
                <h2>חדר</h2>
              </div>
              <div className="room-fields">
                {room.children.map((child, childIndex) => (
                  <div className="child" key={childIndex}>
                    <input
                      className="pd-input"
                      placeholder="שם הילד/ה"
                      aria-label={`שם ילד ${childIndex + 1} בחדר ${roomIndex + 1}`}
                      required
                      value={child.name}
                      onChange={(event) => setName(roomIndex, childIndex, event.target.value)}
                    />
                    {childIndex > 0 && (
                      <button type="button" className="remove" aria-label="הסרת ילד" onClick={() => removeChild(roomIndex, childIndex)}>
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button className="link add-child" type="button" onClick={() => addChild(roomIndex)}>
                + הוספת ילד נוסף המתגורר בחדר
              </button>
            </section>
          ))}
        </div>
        <section aria-labelledby="preview-title" className="preview-promise">
          <p className="preview-eyebrow" dir="ltr" lang="en">
            A LITTLE SNEAK PEEK
          </p>
          <h2 id="preview-title">הקסם שלכם מתחיל כאן.</h2>
          <p className="preview-description">אתם במרחק כמה צעדים מהצצה לחבילת העיצוב שלכם, הכוללת את כל הכלים להפוך אותה למציאות.</p>
          <span aria-hidden="true" className="preview-rule" />
          <p className="preview-free" data-gift-mode={gift ? '' : undefined}>{gift ? 'בואו נמצא את העיצוב שלכם ונממש את המתנה.' : 'ללא התחייבות לרכישה.'}</p>
        </section>
        <section className="existing">
          <h2>
            כבר חברים ב-
            <bdi className="club-inline" dir="ltr">
              Petite Club
            </bdi>
            ?
          </h2>
          <p>לעדכון החדרים ולהתאמת העיצוב למשפחה שלכם</p>
          <button className="link" id="personal" type="button" onClick={onPersonal}>
            עברו לאזור האישי ←
          </button>
          <div className="nav">
            <button className="pd-button pd-button-secondary" id="home" type="button" onClick={onHome}>
              לדף הבית
            </button>
            <button className="pd-button pd-button-primary" type="submit">
              המשך{' '}
              <svg fill="none" height="20" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" width="20" aria-hidden="true">
                <path d="M20 12H4m7-7-7 7 7 7" />
              </svg>
            </button>
          </div>
        </section>
      </form>
    </>
  )
}

/* ---------- 02 · Child ---------- */

function ageUnit(age: number) {
  return age === 1 ? 'שנה' : 'שנים'
}

function ChildStep({ child, onChange, nav }: { child: RoomChild; onChange: (partial: Partial<RoomChild>) => void; nav: ReactNode }) {
  const name = child.name.trim() || 'הילד/ה'
  const maxAge = MAX_CHILD_AGE
  const options = [
    { value: 'boy' as const, en: 'Boy', he: 'בן' },
    { value: 'girl' as const, en: 'Girl', he: 'בת' },
  ]
  return (
    <>
      <StepHead stage={2} title={`קצת על ${name}`} intro="בואו נכיר טוב יותר." />
      <h2 className="pd-h2">בן או בת?</h2>
      <div aria-label="בן או בת" className="choices" role="group">
        {options.map((option) => (
          <button
            key={option.value}
            aria-pressed={child.gender === option.value}
            className="pd-choice choice"
            type="button"
            onClick={() => onChange({ gender: option.value })}
          >
            <span className="choice-en" lang="en">
              {option.en}
            </span>
            <span aria-hidden="true" className="choice-rule" />
            <span className="choice-he">{option.he}</span>
          </button>
        ))}
      </div>
      <section className="age-section">
        <h2 className="pd-h2" id="age-label">
          באיזה גיל?
        </h2>
        <div className="age-display">
          <output htmlFor="age" id="age-value">
            {child.age}
          </output>
          <span id="unit">{ageUnit(child.age)}</span>
        </div>
        <div className="range-wrap">
          <input
            aria-labelledby="age-label"
            id="age"
            max={maxAge}
            min={0}
            step={1}
            type="range"
            value={child.age}
            style={{ ['--fill' as string]: `${(100 * child.age) / maxAge}%` }}
            onChange={(event) => onChange({ age: Number(event.target.value) })}
          />
          <div className="range-labels">
            <span>0</span>
            <span>{maxAge}</span>
          </div>
        </div>
        {nav}
      </section>
    </>
  )
}

/* ---------- 03 · Design direction ---------- */

function DesignGenderStep({ room, value, onChange, nav, note }: { room: QuestionnaireRoom; value: CatalogGender | ''; onChange: (gender: CatalogGender) => void; nav: ReactNode; note?: ReactNode }) {
  const options: { value: CatalogGender; en: string; he: string; detail?: ReactNode }[] = [
    { value: 'boy', en: 'Boy', he: 'חדר לבן' },
    { value: 'girl', en: 'Girl', he: 'חדר לבת' },
    {
      value: 'unisex',
      en: 'Neutral',
      he: 'חדר ניטרלי',
      detail: (
        <>
          מתאים
          <br />
          לבנים ולבנות
        </>
      ),
    },
  ]
  return (
    <>
      <StepHead stage={3} title={`איך נעצב את ${roomPhrase(room)}?`} intro="נושאי העיצוב והגוונים יותאמו לבחירה שלכם." />
      {note}
      <div aria-label="כיוון עיצוב החדר" className="choices" role="group">
        {options.map((option) => (
          <button key={option.value} aria-pressed={value === option.value} className="pd-choice choice" type="button" onClick={() => onChange(option.value)}>
            <span className="choice-en" lang="en">
              {option.en}
            </span>
            <span aria-hidden="true" className="choice-rule" />
            <span className="choice-he">{option.he}</span>
            <span className="choice-detail">{option.detail}</span>
          </button>
        ))}
      </div>
      {nav}
    </>
  )
}

/** More than one child in the room, close in age: the theme follows one child's age. */
function DesignAgeStep({ room, onChange, nav }: { room: QuestionnaireRoom; onChange: (choice: AgeChoice) => void; nav: ReactNode }) {
  const selected = room.ageChoice?.type === 'child' ? room.ageChoice.childIndex : -1
  return (
    <>
      <StepHead stage={3} title={`לפי איזה גיל נבחר את נושא העיצוב ${roomPhrase(room, 'le')}?`} intro="כשילדים בגילאים שונים חולקים חדר, בוחרים את הנושא לפי גילו של אחד מהם." />
      <div aria-label="בחירת גיל לנושא העיצוב" className={`choices ${room.children.length === 2 ? 'two' : ''}`} role="group">
        {room.children.map((child, index) => (
          <button
            key={index}
            aria-pressed={selected === index}
            className="pd-choice choice"
            type="button"
            onClick={() => onChange({ type: 'child', childIndex: index })}
          >
            <span className="choice-en">{child.age}</span>
            <span aria-hidden="true" className="choice-rule" />
            <span className="choice-he">{child.name}</span>
            <span className="choice-detail">{childAgeLabel(child)}</span>
          </button>
        ))}
      </div>
      {nav}
    </>
  )
}

/* ---------- 04 · Theme ---------- */

function ThemePicker({
  room,
  gender,
  age,
  value,
  onChange,
  isBought,
  nav,
}: {
  room: QuestionnaireRoom
  gender: CatalogGender
  age: number
  value: string
  onChange: (theme: string) => void
  isBought?: (theme: CatalogTheme) => boolean
  nav: ReactNode
}) {
  const all = getQuestionnaireThemesForChild(gender, age)
  const themes = isBought ? [...all.filter((t) => !isBought(t)), ...all.filter((t) => isBought(t))] : all
  const crossAge = isCrossAgeRoom(room)
  const named = room.children.filter((child) => child.name.trim())
  // Title and subtitle are editable from the admin site-texts editor ({name} stands for the children's names).
  const { text, editing } = useSiteTexts()
  const names = formatRoomNames(named)
  const title = themeTitle(room)
  const titleTemplate = names ? title.split(names).join('{name}') : title
  const titleKey = crossAge ? 'questionnaire.theme.title.shared' : `questionnaire.theme.title.${gender}.${named.length > 1 ? 'multiple' : 'single'}`
  const subtitleTemplate = 'נושאים המותאמים לגיל של {name}'
  const fill = (template: string) => template.split('{name}').join(names)
  const intro = crossAge ? (
    'נושאים חוצי גילאים, שמתאימים לחדר משותף.'
  ) : named.length === 1 ? (
    editing ? (
      <EditableText k="questionnaire.theme.subtitle">{subtitleTemplate}</EditableText>
    ) : (
      fill(text('questionnaire.theme.subtitle', subtitleTemplate))
    )
  ) : (
    `נושאים מותאמים ל${getAgeGroup(catalogAgeForSelection(gender, age)).label.toLowerCase()}`
  )
  return (
    <>
      <StepHead stage={4} title={editing ? <EditableText k={titleKey}>{titleTemplate}</EditableText> : fill(text(titleKey, titleTemplate))} intro={intro} />
      <div aria-label="בחירת נושא העיצוב" className="choices" role="group">
        {themes.map((theme) => (
          <button
            key={theme.id}
            aria-pressed={themeHasName(theme, value)}
            className="pd-choice choice"
            type="button"
            data-theme-id={theme.id}
            onClick={() => onChange(theme.name)}
          >
            <ThemeGlyph themeId={theme.id} />
            <span>{theme.name}</span>
            {isBought?.(theme) && <small className="bought">כבר עיצבתם בנושא הזה</small>}
          </button>
        ))}
      </div>
      {nav}
    </>
  )
}

/* ---------- 05 · Palette ---------- */

function ColorPicker({
  room,
  gender,
  age,
  theme,
  value,
  onChange,
  nav,
}: {
  room: QuestionnaireRoom
  gender: CatalogGender
  age: number
  theme: string
  value: string
  onChange: (colorPreference: string) => void
  nav: ReactNode
}) {
  const { colorScales } = useData()
  const available = filterColorScalesForChild(colorScales, gender, age, theme)
  const options = getQuestionnaireOptionsForScales(available)
    .map((option) => ({ ...option, display: PALETTE_DISPLAY[option.scaleId], scale: available.find((scale) => scale.id === option.scaleId)! }))
    .sort((a, b) => (a.display?.order ?? 99) - (b.display?.order ?? 99))
  const current = options.find((option) => option.name === value) ?? options[0]
  const swatches = current
    ? current.display?.swatches ?? current.swatches.slice(0, 6).map((swatch) => ({ he: swatch.name, en: SWATCH_ENGLISH[swatch.name] ?? '', hex: swatch.hex }))
    : []
  return (
    <>
      <StepHead
        stage={5}
        label="COLOR PALETTE"
        line
        title={
          <>
            <span className="title-star" aria-hidden="true">✦</span> בחרו את סקאלת הגוונים <span className="title-star" aria-hidden="true">✦</span>
            <span className="title-room">{roomPhrase(room, 'le')}</span>
          </>
        }
      />
      {current && (
        <div className="palette-show" data-palette-show={current.scaleId}>
          <h2 className="palette-he">{current.display?.he ?? scaleTitle(current.name)}</h2>
          {current.display?.en && <div className="palette-en">{current.display.en}</div>}
          <p className="palette-text">{colorScaleDescription(current.scale) || current.benefit}</p>
          <div className="palette-swatches">
            {swatches.map((swatch, index) => (
              <div className="palette-swatch" key={`${swatch.hex}-${index}`}>
                <i style={{ background: swatch.hex }} />
                <strong>{swatch.he}</strong>
                {swatch.en && <span>{swatch.en}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="palette-tabs" role="radiogroup" aria-label="סקאלת הגוונים">
        {options.map((option) => (
          <label className="palette-tab" key={option.scaleId} data-scale={option.scaleId}>
            <span className="strip">
              {(option.display?.strip ?? displayPaletteHexes(option.scaleId, option.colors)).map((hex, index) => (
                <span key={`${hex}-${index}`} style={{ background: hex }} />
              ))}
            </span>
            <input name="palette" type="radio" value={option.name} checked={value === option.name} onChange={() => onChange(option.name)} />
            <strong>{option.display?.he ?? scaleTitle(option.name)}</strong>
            {option.display?.en && <span className="en">{option.display.en}</span>}
          </label>
        ))}
      </div>
      {nav}
    </>
  )
}

function scaleTitle(label: string) {
  return label.replace(/[\s️]*\p{Extended_Pictographic}️?/gu, '').trim()
}

/** The feature wall belongs to the palette stage: the last choice of the room. */
function WallDesignPicker({ room, value, onChange, nav }: { room: QuestionnaireRoom; value: string; onChange: (wall: string) => void; nav: ReactNode }) {
  const options = [
    {
      value: 'covering',
      title: 'חיפוי קיר דקורטיבי',
      text: 'פתרון מעוצב ללא לכלוך של צבע, עם אפשרות להסרה בקלות.',
      image: '/assets/wall-panel-v5.jpg',
      imageKey: 'questionnaire.wallCoveringImg',
    },
    {
      value: 'paint',
      title: 'קיר מרכזי בצביעה',
      text: 'צביעת קיר אחד – עבודה פשוטה יחסית. בסיס על-זמני שמתאים לכל גיל.',
      image: '/assets/wall-paint-v4.jpg',
      imageKey: 'questionnaire.wallPaintImg',
    },
  ]
  return (
    <>
      <StepHead stage={5} label="THE FEATURE WALL" title={<>איך תרצו לעצב את הקיר המרכזי {roomPhrase(room, 'be')}?</>} intro="בחרו את האופציה המתאימה לכם." />
      <p className="wall-note" data-wall-note>
        ההדמיות נועדו להמחשת סוג הקיר המרכזי בלבד ואינן משקפות את עיצוב החדר עצמו
      </p>
      <div data-wall-options>
        {options.map((option) => (
          <label className="palette" key={option.value} data-wall={option.value}>
            <input name="wall" type="radio" value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
            <EditableImage k={option.imageKey} src={option.image} alt={option.title} className="wall-image" />
            <span className="pd-h2 name">{option.title}</span>
            <span className="pd-support">{option.text}</span>
          </label>
        ))}
      </div>
      {nav}
    </>
  )
}

function childAgeLabel(child: RoomChild) {
  const who = child.gender === 'girl' ? 'בת' : 'בן'
  if (child.age === 0) return `${who} עד שנה`
  if (child.age === 1) return `${who} שנה`
  if (child.age === 2) return `${who} שנתיים`
  return `${who} ${child.age}`
}

function themeTitle(room: QuestionnaireRoom) {
  const named = room.children.filter((child) => child.name.trim())
  if (isCrossAgeRoom(room)) return `נושאים חוצי גילאים לחדר של ${formatRoomNames(named)}`
  if (named.length === 1) {
    const child = named[0]
    // The child's own gender first: a neutral design does not change how we speak about the child.
    const who = child.gender === 'girl' || child.gender === 'boy' ? child.gender : room.designGender
    const verb = who === 'girl' ? 'אוהבת' : who === 'boy' ? 'אוהב' : 'אוהב/ת'
    return `איזה נושא ${child.name} ${verb}?`
  }
  const verb = named.every((child) => child.gender === 'girl') ? 'אוהבות' : 'אוהבים'
  return `איזה נושא אחד ${formatRoomNames(named)} ${verb}?`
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
    const steps=buildQuestionnaireSteps(rooms)
    const firstIncomplete=steps.findIndex(step=>{
      if(step.kind==='rooms')return rooms.some(r=>r.children.some(c=>!c.name.trim()))
      const r=rooms[step.roomIndex]
      if(step.kind==='child')return !r.children[step.childIndex]?.gender
      if(step.kind==='design-gender')return !r.designGender
      if(step.kind==='design-age')return !r.ageChoice
      if(step.kind==='theme')return !r.theme
      if(step.kind==='color')return !r.colorPreference
      return false
    })
    return { rooms, stepIndex: Math.max(0, Math.min(saved.stepIndex, firstIncomplete<0?steps.length-1:firstIncomplete)) }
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


export function QuestionnairePage() {
  const navigate = useNavigate()
  const { colorScales, loading: catalogLoading } = useData()
  const { user, loading: authLoading } = useAuth()
  const [searchParams] = useSearchParams()
  // Admin › טקסטים באתר opens the wall step directly, with a sample room, to replace its images.
  const wallPreview = searchParams.get('editWall') === '1'
  // "חדר נוסף, עולם חדש" (account): a fresh questionnaire for another room, starting from the child's name.
  const freshStart = searchParams.get('new') === '1'
  const [stepIndex, setStepIndex] = useState(() =>
    wallPreview ? 5 : searchParams.get('roomId') || freshStart ? 0 : restoreRooms()?.stepIndex ?? 0,
  )

  // "New design for these rooms": start from each room's children (ages updated since purchase).
  const redesignRoomIds = (searchParams.get('roomId') || '').split(',').filter(Boolean)
  const redesignEntries = redesignRoomIds.flatMap((roomId) => {
    // A room whose design already moved to the archive is still this room: same children, same 10% renewal.
    const entry = user && latestEntry(user.children, roomId)
    if (!user || !entry) return []
    const kids = entry.archivedAt ? waitingKids(user, entry) : roomKids(entry)
    return kids.length ? [{ ...entry, roomChildren: kids }] : []
  })
  const roomsFromEntries = (entries: typeof redesignEntries): QuestionnaireRoom[] =>
    entries.map((entry) => {
      return normalizeRoom({
        ...emptyRoom(),
        roomId: entry.roomId,
        children: (entry.roomChildren ?? []).map((child) => ({
          name: child.name,
          gender: (['boy', 'girl', 'unisex'].includes(child.gender) ? child.gender : '') as RoomChild['gender'],
          // The age bucket follows the birth date when the family saved one.
          age: Math.min(18, ageFromBirthDate(child.birthDate) ?? child.age + Math.floor(getYearsSincePurchase(child.ageAt || entry.purchaseDate))),
        })),
      })
    })
  // A tab that was reloaded (by the visitor or by the phone) continues from the saved answers.
  const [resumed] = useState(() => (redesignRoomIds.length || wallPreview || freshStart ? null : restoreRooms()))
  // My Family › הוספת חדר: the children chosen there (a new child, or children from a shared room) are already known.
  const familyKids = (() => {
    if (!freshStart) return [] as RoomChild[]
    try {
      const raw = JSON.parse(searchParams.get('kids') || '[]')
      return (Array.isArray(raw) ? raw : []).slice(0, 6).flatMap((k): RoomChild[] =>
        k && typeof k.name === 'string' && k.name.trim()
          ? [{ name: k.name.trim().slice(0, 40), gender: (['boy', 'girl', 'unisex'].includes(k.gender) ? k.gender : '') as RoomChild['gender'], age: Math.max(0, Math.min(18, Number(k.age) || 0)) }]
          : [],
      )
    } catch {
      return [] as RoomChild[]
    }
  })()
  const [rooms, setRooms] = useState<QuestionnaireRoom[]>(() =>
    familyKids.length
      ? [normalizeRoom({ ...emptyRoom(), children: familyKids })]
      : wallPreview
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
    if (!resumed && !wallPreview) trackQuestionnaire('start')
  }, [])

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'השאלון | PETITE DREAMS'
    return () => {
      document.title = previousTitle
    }
  }, [])

  // Children chosen from the family profile (redesign, My Family › הוספת חדר) are not asked again (QA-03).
  const [askKids, setAskKids] = useState(false)
  const knownChildren = !askKids && !wallPreview && (redesignEntries.length > 0 || familyKids.length > 0)
  const steps = buildQuestionnaireSteps(rooms, wallPreview, knownChildren)
  const safeIndex = Math.min(stepIndex, steps.length - 1)
  const current = steps[safeIndex]

  useEffect(() => {
    if (safeIndex > 0 && !wallPreview) trackQuestionnaire('step', { stepKind: current.kind, stepIndex: safeIndex })
  }, [safeIndex, current.kind])

  const completed = useRef(false)
  useEffect(() => {
    if (redesignRoomIds.length === 0 && !completed.current && !wallPreview) saveQuestionnaireProgress(rooms, safeIndex)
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
    const queryParams = new URLSearchParams({ rooms: JSON.stringify(rooms.map(room=>({...room,wallDesignOption:wallPreview?room.wallDesignOption:'paint'}))) })
    window.scrollTo(0, 0)
    navigate(`/preview/recommended?${queryParams.toString()}`)
  }

  // A new design for one existing room starts at "החדר הבא שלי", so the first step can go back there.
  const readyPath = redesignRoomIds.length === 1 && knownChildren ? `/account/family?view=ready&room=${encodeURIComponent(redesignRoomIds[0])}` : ''
  const handleBack = () => {
    if (safeIndex > 0) {
      setStepIndex(safeIndex - 1)
      window.scrollTo(0, 0)
    } else if (readyPath) {
      navigate(readyPath)
    }
  }


  const stage = stageOf(current)
  const screen = `v11-s0${stage}`
  const nav = (
    <StepNav onBack={handleBack} onNext={handleNext} nextDisabled={!canProceed()} backDisabled={safeIndex === 0 && !readyPath} />
  )
  const room = current.kind === 'rooms' ? undefined : rooms[current.roomIndex]
  const profile = room ? roomDesignProfile(room) : undefined

  const redesignNote =
    redesignEntries.length > 0 && rooms.some((item) => item.roomId) ? (
      <p className="intro-note redesign-note">
        עיצוב חדש {redesignEntries.length === 1 ? 'לחדר' : 'לחדרים'} של {redesignEntries.map((entry) => formatRoomNames(entry.roomChildren ?? [])).join(' ושל ')}. אחרי
        הרכישה החבילה הנוכחית תעבור לארכיון באזור האישי, וכל התוכן שלה יישאר זמין לצפייה.
      </p>
    ) : undefined

  const knownNote =
    knownChildren && steps[0]?.kind !== 'rooms' && safeIndex === 0 ? (
      <p className="redesign-foot" data-known-kids>
        {rooms.map((item) => item.children.map((child) => `${child.name} · ${childAgeLabel(child)}`).join(', ')).join(' | ')}
        {' - '}לפי הפרופיל המשפחתי.{' '}
        <a href="/account/family">לתיקון פרטים</a>
        {' · '}
        <button type="button" className="link" onClick={() => { setAskKids(true); setStepIndex(0) }}>
          הוספת חדר נוסף להזמנה
        </button>
      </p>
    ) : undefined

  // Themes, scales and wall pictures come from the studio's catalogue: wait for it instead of showing the built-in ones first.
  if ((catalogLoading && ['theme', 'color', 'wall'].includes(current.kind)) || (authLoading && redesignRoomIds.length > 0 && redesignEntries.length === 0)) return <PageLoading />

  return (
    <Screen screen={screen}>
      <ErrorBoundary resetKey={`${safeIndex}`} where={() => ({ stepKind: current.kind, stepIndex: safeIndex })}>
        {current.kind === 'rooms' && (
          <RoomsStep
            rooms={rooms}
            onChange={(next) => setRooms(next.map((item) => normalizeRoom(item)))}
            onSubmit={() => canProceed() && handleNext()}
            onHome={() => navigate('/')}
            onPersonal={() => navigate('/account')}
            note={redesignNote}
          />
        )}

        {current.kind === 'child' && room && (
          <ChildStep
            child={room.children[current.childIndex]}
            onChange={(partial) => updateChild(current.roomIndex, current.childIndex, partial)}
            nav={nav}
          />
        )}

        {current.kind === 'design-gender' && room && (
          <DesignGenderStep
            room={room}
            value={room.designGender}
            onChange={(designGender) => updateRoom(current.roomIndex, (item) => normalizeRoom({ ...item, designGender }))}
            nav={<>{nav}{knownNote}</>}
          />
        )}

        {current.kind === 'design-age' && room && (
          <DesignAgeStep room={room} onChange={(ageChoice) => updateRoom(current.roomIndex, (item) => normalizeRoom({ ...item, ageChoice }))} nav={nav} />
        )}

        {current.kind === 'theme' && room && profile && (
          <ThemePicker
            room={room}
            gender={profile.gender}
            age={profile.age}
            value={room.theme}
            onChange={(theme) => applyTheme(current.roomIndex, theme)}
            isBought={room.roomId ? (theme) => themeBought(user?.children ?? [], theme, room.roomId) : undefined}
            nav={nav}
          />
        )}

        {current.kind === 'color' && room && profile && room.theme !== '' && (
          <ColorPicker
            room={room}
            gender={profile.gender}
            age={profile.age}
            theme={room.theme}
            value={room.colorPreference}
            onChange={(colorPreference) => updateRoom(current.roomIndex, (item) => ({ ...item, colorPreference }))}
            nav={nav}
          />
        )}

        {current.kind === 'wall' && room && (
          <WallDesignPicker
            room={room}
            value={room.wallDesignOption}
            onChange={(wallDesignOption) => updateRoom(current.roomIndex, (item) => ({ ...item, wallDesignOption }))}
            nav={nav}
          />
        )}
      </ErrorBoundary>
    </Screen>
  )
}
