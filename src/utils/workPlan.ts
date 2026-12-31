import type { Row } from '../components/shopping/model'
import { isPaintItem, isWallLayout, WALL_LAYOUTS } from './paint'

/** Approved copy for the professional work PDF. Sample quantities in the preview are not defaults. */
export const QUOTE_LETTER =
  'שלום, נשמח לקבל הצעת מחיר עבור העבודות במפרט שלהלן, בצירוף לוח זמנים משוער. ההצעה לעבודה בלבד: חומרי הגמר, הפריטים והדבק הייעודי, ככל שנדרש, יסופקו על ידינו. נא לכלול את כלי העבודה ואביזרי ההתקנה הבסיסיים (כגון ברגים ודיבלים), לפי הצורך.'

export const METER_NOTE =
  'חשוב: מחיר למטר אינו המחיר הכולל. מחיר למ״ר או למטר רץ הוא מחיר ליחידה בלבד. המחיר הכולל יחושב לפי המחיר ליחידה כפול המטרז׳ המדויק שיימדד בחדר (שטח הצביעה או אורך הקרניז, למשל).'

export const WORK_DISCLAIMER =
  'המפרט מרכז עבודות אפשריות ליישום הסטיילינג ואינו תוכנית עבודה אדריכלית. הלקוח ובעל המקצוע יסכמו את היקף העבודה לאחר בדיקת החדר, המידות, הכמויות, התשתיות והוראות היצרן. ההתקשרות, הצעת המחיר, התשלום והביצוע נעשים ישירות ביניהם. Petite Dreams אינה צד להתקשרות ואינה מבצעת, מנהלת או מפקחת על העבודות.'

export const IMAGE_DISCLAIMER =
  'ההדמיה להמחשת הקונספט העיצובי בלבד ואינה מותאמת למידות ומיקומי הפריטים בחדר הלקוח. ניתן לבחור אילו פריטים ליישם בפועל.'

export type WorkRow = {
  type: string
  detail: string
  quantity: string
  basis: string
  meter: boolean
}

export type WorkPlan = {
  collectionEn: string
  collectionHe: string
  roomTitle: string
  versionLabel: string
  producedAt: Date
  shadeName: string
  shadeCode: string
  shadeHex: string
  palette: { hex: string; label: string }[]
  hero: string
  rows: WorkRow[]
  meterPricing: boolean
}

type Count = { n: number; unit: 'יחידה' | 'ערכה' | 'סט' }

const textOf = (row: Row) => `${row.selected.name || ''} ${row.selected.notes || ''} ${row.category || ''}`

function unitWord(n: number, one: string, many: string) {
  return n === 1 ? `${n} ${one}` : `${n} ${many}`
}

/** Package quantity: saved basket quantity, then the manifest quantity, then a count written on the item. */
export function packageCount(row: Row): Count {
  const named = textOf(row)
  const kit = /ערכ/.test(named)
  const set = /(?:^|[^\u0590-\u05FF])סט(?:$|[^\u0590-\u05FF])/.test(named)
  const unit: Count['unit'] = kit ? 'ערכה' : set ? 'סט' : 'יחידה'
  if (row.choice.qty != null || row.selected.quantity != null || row.item.quantity != null) return { n: row.qty, unit }
  const note = `${row.selected.notes || ''}`
  const match = note.match(/(\d+)\s*(יחידות|יחידה|ערכות|ערכה|סטים|סט)/)
  if (match) {
    const word = match[2]
    const parsed: Count['unit'] = /ערכ/.test(word) ? 'ערכה' : /סט/.test(word) ? 'סט' : 'יחידה'
    return { n: Number(match[1]), unit: parsed }
  }
  return { n: row.qty, unit }
}

function countLabel(count: Count) {
  if (count.unit === 'ערכה') return unitWord(count.n, 'ערכה', 'ערכות')
  if (count.unit === 'סט') return unitWord(count.n, 'סט', 'סטים')
  return unitWord(count.n, 'יחידה', 'יחידות')
}

function shortName(name: string) {
  const clean = name.replace(/^צבע לקיר המרכזי:\s*/, '').replace(/\s+/g, ' ').trim()
  return clean.length > 42 ? `${clean.slice(0, 40).trim()}…` : clean
}

function isWallpaper(row: Row) {
  return /טפט|חיפוי קיר|wallpaper/i.test(textOf(row)) && !isPaintItem(row.selected)
}

function isSticker(row: Row) {
  return /מדבק|סטיקר|sticker/i.test(textOf(row))
}

function isCornice(row: Row) {
  return /קרניז|cornice/i.test(textOf(row))
}

function isLight(row: Row) {
  return /אהיל|מנורת תקרה|מנורת קיר|גוף תאורה|נברשת|pendant|chandelier|ceiling/i.test(textOf(row)) && !/מנורת לילה|לילה/.test(row.selected.name)
}

function hangKind(row: Row): string | null {
  const text = textOf(row)
  if (isLight(row) || isPaintItem(row.selected) || isWallpaper(row) || isSticker(row) || isCornice(row)) return null
  if (/וילון|curtain|blind/i.test(text)) return 'וילון'
  if (/מדפ|מדף|shel/i.test(text) && !/דקורציה.*מדפ|למדף/.test(text)) return 'מדף'
  if (/מסגר|תמונ|פוסטר|איור|הדפס|מראה|frame|poster|mirror/i.test(text)) return 'תמונה'
  if (/דקורציית קיר|קישוט קיר|wall decor/i.test(text)) return 'פריט קיר'
  return null
}

function hangPhrase(kind: string, n: number) {
  if (kind === 'וילון') return unitWord(n, 'וילון', 'וילונות')
  if (kind === 'מדף') return unitWord(n, 'מדף', 'מדפים')
  if (kind === 'תמונה') return unitWord(n, 'תמונה', 'תמונות')
  return unitWord(n, 'פריט קיר', 'פריטי קיר')
}

function instruction(row: Row, fallback: string) {
  const note = (row.selected.notes || '').replace(/\s+/g, ' ').trim()
  if (note && note.length <= 90 && !/^https?:/i.test(note)) return note
  return fallback
}

/**
 * Work rows for the professional PDF.
 * Source: the listed package rows after saved Mix & Match, plus the studio wall treatment.
 * Paint, wallpaper and cornice are priced per measured unit. No area, length or total is invented.
 */
export function buildWorkRows(rows: Row[], wall: string, wallLayout?: string): WorkRow[] {
  const listed = rows
  const out: WorkRow[] = []
  const layout = isWallLayout(wallLayout) ? WALL_LAYOUTS[wallLayout] : undefined
  const paints = listed.filter((row) => isPaintItem(row.selected))
  const coverings = listed.filter(isWallpaper)
  const stickers = listed.filter(isSticker)
  const cornices = listed.filter(isCornice)
  const lights = listed.filter(isLight)

  if (wall !== 'covering' || paints.length) {
    const shade = paints[0] ? shortName(paints[0].selected.name) : ''
    const detail = [layout?.description, shade ? `גוון: ${shade}` : '', paints[0] ? instruction(paints[0], '') : '']
      .filter(Boolean)
      .join(' ')
    out.push({
      type: 'צביעה',
      detail: detail || 'צביעה לפי טיפול הקיר שנקבע בחבילה.',
      quantity: layout?.name || 'לפי טיפול הקיר בחבילה',
      basis: 'למ״ר צביעה',
      meter: true,
    })
  }

  if (wall === 'covering' || coverings.length) {
    const item = coverings[0]
    const count = item ? packageCount(item) : null
    const measured = !count || count.unit === 'יחידה'
    out.push({
      type: 'טפט / חיפוי',
      detail: item ? instruction(item, `התקנת ${shortName(item.selected.name)} לפי הוראות היצרן.`) : 'חיפוי הקיר שנבחר בחבילה, לפי הוראות היצרן.',
      quantity: measured ? layout?.name || 'לפי המדידה בחדר' : countLabel(count),
      basis: measured ? 'למ״ר' : count?.unit === 'סט' ? 'לסט' : 'לערכה',
      meter: measured,
    })
  }

  if (stickers.length) {
    const total = stickers.reduce((sum, row) => sum + packageCount(row).n, 0)
    const names = stickers.map((row) => shortName(row.selected.name)).join(', ')
    out.push({
      type: 'מדבקות קיר',
      detail: `יישום ${names} לפי הוראות היצרן.`,
      quantity: unitWord(total, 'ערכה', 'ערכות'),
      basis: 'לערכה',
      meter: false,
    })
  }

  for (const row of cornices) {
    out.push({
      type: 'קרניז',
      detail: instruction(row, `התקנת ${shortName(row.selected.name)} לפי הוראות היצרן.`),
      quantity: 'לפי המדידה בחדר',
      basis: 'למטר רץ',
      meter: true,
    })
  }

  const hangs = listed.map((row) => ({ row, kind: hangKind(row) })).filter((item): item is { row: Row; kind: string } => Boolean(item.kind))
  if (hangs.length) {
    const groups = new Map<string, number>()
    for (const item of hangs) groups.set(item.kind, (groups.get(item.kind) || 0) + packageCount(item.row).n)
    const quantity = [...groups.entries()].map(([kind, n]) => hangPhrase(kind, n)).join(', ')
    const names = hangs.map((item) => shortName(item.row.selected.name)).join(', ')
    out.push({
      type: 'תלייה והתקנה',
      detail: `תלייה והתקנה של ${names}, לפי הוראות היצרן.`,
      quantity,
      basis: 'לפריט',
      meter: false,
    })
  }

  if (lights.length) {
    const total = lights.reduce((sum, row) => sum + packageCount(row).n, 0)
    const names = lights.map((row) => shortName(row.selected.name)).join(', ')
    out.push({
      type: 'תאורה',
      detail: `התקנת ${names} בידי חשמלאי בעל רישיון מתאים, ככל שנדרש.`,
      quantity: unitWord(total, 'גוף תאורה', 'גופי תאורה'),
      basis: 'לגוף תאורה',
      meter: false,
    })
  }

  return out
}

export function workFileName(collectionEn: string, at = new Date()) {
  const slug = (collectionEn || 'package').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'package'
  const stamp = at.toISOString().slice(0, 16).replace(/[:T]/g, '-')
  return `Petite-Dreams-${slug}-work-plan-${stamp}.pdf`
}
