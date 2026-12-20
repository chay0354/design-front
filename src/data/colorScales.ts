export interface ColorSwatch {
  roleLabel: string
  code?: string
  name: string
  hex: string
}

export interface ColorScale {
  id: string
  name: string
  questionnaireKeywords: string[]
  colors: ColorSwatch[]
  /** One line shown under the scale name on the package preview. */
  description?: string
}

const SCALE_DESCRIPTIONS: Record<string, string> = {
  // V8 approved rotating texts (palette step).
  'warm-natural': 'גווני אדמה ופשתן יוצרים תחושה חמימה, טבעית ועוטפת, ומשתלבים יפה עם עץ וחומרים טבעיים.',
  'calming-blues': 'גוונים מרגיעים שמשרים שלווה ומתאימים לשעות של משחק ומנוחה',
  'fresh-greens': 'גוונים בהשראת הטבע, המעניקים לחדר תחושה רעננה, שקטה והרמונית.',
  'elegant-grays': 'למראה נקי ואלגנטי שיוצר שקט בעין ונותן במה לאישיות של הילד',
  'happy-colorful': 'שילוב צבעוני ושמח שמעורר דמיון, אנרגיה ויצירתיות',
  'soft-pinks': 'גווני ורוד מעודנים בשילוב פשתן, היוצרים תחושה רכה, חמימה והרמונית.',
  'sunny-yellows': 'גוונים שמשיים ומאירים שמכניסים לחדר אור, שמחה וחום',
}

/** The admin-edited description, or the default one for the built-in scales. */
export function colorScaleDescription(scale: ColorScale): string {
  return scale.description?.trim() || SCALE_DESCRIPTIONS[scale.id] || ''
}

/** Color scales from petite dreams.xlsx — Tambour codes and shade names */
export const colorScales: ColorScale[] = [
  {
    id: 'warm-natural',
    name: 'חמים טבעיים',
    questionnaireKeywords: ['חמים'],
    colors: [
      { roleLabel: 'גוון בסיס — קיר', name: 'שמנת חמה', hex: '#E9D7BE' },
      { roleLabel: 'גוון תומך 1', name: 'בז׳ בהיר', hex: '#DAC8B7' },
      { roleLabel: 'גוון תומך 2', name: 'טאופ חם', hex: '#C8BDAE' },
      { roleLabel: 'גוון דגש', name: 'מרווה מאובקת', hex: '#AEB29B' },
      { roleLabel: 'גוון תומך 3', name: 'בז׳ חם', hex: '#E6DACD' },
    ],
  },
  {
    id: 'calming-blues',
    name: 'סקלת כחולים 1',
    questionnaireKeywords: ['כחול'],
    colors: [
      { roleLabel: 'גוון דגש', name: 'כחול אבקתי', hex: '#4B7184' },
      { roleLabel: 'גוון תומך 1', name: 'כחול רך', hex: '#90B1C0' },
      { roleLabel: 'גוון תומך 2', name: 'כחול בהיר', hex: '#D0DDE3' },
      { roleLabel: 'גוון בסיס — קיר', name: 'שמנת רכה', hex: '#F5EDE2' },
      { roleLabel: 'גוון תומך 3', name: 'בז׳ חם', hex: '#E6DACD' },
    ],
  },
  {
    id: 'fresh-greens',
    name: 'ירוקים 1',
    questionnaireKeywords: ['ירוק'],
    colors: [
      { roleLabel: 'גוון בסיס — קיר', code: '415.0', name: 'חאקי בהיר', hex: '#BDB896' },
      { roleLabel: 'גוון תומך 1', name: 'חלוקי נחל', hex: '#B8C5B0' },
      { roleLabel: 'גוון תומך 2', name: 'אפור אקליפטוס', hex: '#9BAA9E' },
      { roleLabel: 'גוון תומך 3', name: 'ירוק פיסטוק בהיר', hex: '#C5D89A' },
      { roleLabel: 'גוון דגש', name: 'ירוק יער כהה', hex: '#3D5034' },
    ],
  },
  {
    id: 'elegant-grays',
    name: 'סקלת אפורים',
    questionnaireKeywords: ['אפור'],
    colors: [
      { roleLabel: 'גוון בסיס — קיר', name: 'אפור ענן', hex: '#D8D8D6' },
      { roleLabel: 'גוון תומך 1', name: 'אפור בהיר', hex: '#C5C5C3' },
      { roleLabel: 'גוון תומך 2', name: 'אפור אבן', hex: '#A8AAA9' },
      { roleLabel: 'גוון דגש', name: 'אפור כחלחל', hex: '#868C8C' },
      { roleLabel: 'גוון תומך 3', name: 'שמנת רכה', hex: '#F5EDE2' },
    ],
  },
  {
    id: 'happy-colorful',
    name: 'סקלה צבעונית',
    questionnaireKeywords: ['צבעוני'],
    colors: [
      { roleLabel: 'גוון דגש', name: 'מרווה', hex: '#98A68F' },
      { roleLabel: 'גוון תומך 1', name: 'מרווה בהירה', hex: '#C0CBBA' },
      { roleLabel: 'גוון תומך 2', name: 'טרקוטה רכה', hex: '#CC9978' },
      { roleLabel: 'גוון תומך 3', name: 'אפרסק', hex: '#DFB192' },
      { roleLabel: 'גוון בסיס — קיר', name: 'ורוד אבקתי', hex: '#EBD5CF' },
    ],
  },
  {
    id: 'soft-pinks',
    name: 'סקלת ורודים',
    questionnaireKeywords: ['ורוד'],
    colors: [
      { roleLabel: 'גוון בסיס — קיר', name: 'ורוד אבקה', hex: '#E8C4C4' },
      { roleLabel: 'גוון תומך 1', name: 'ורוד ערב', hex: '#D4939A' },
      { roleLabel: 'גוון תומך 2', name: 'שמנת ורדרד', hex: '#F5E6E8' },
      { roleLabel: 'גוון תומך 3', name: 'ורוד מעושן', hex: '#C9A0A8' },
      { roleLabel: 'גוון דגש', name: 'ורוד עמוק', hex: '#B87A8A' },
    ],
  },
  {
    id: 'sunny-yellows',
    name: 'סקלת צהובים',
    questionnaireKeywords: ['צהוב'],
    colors: [
      { roleLabel: 'גוון בסיס — קיר', name: 'צהוב חלמי', hex: '#F5E6B8' },
      { roleLabel: 'גוון תומך 1', name: 'חמניה עדינה', hex: '#E8C878' },
      { roleLabel: 'גוון תומך 2', name: 'קרם שמש', hex: '#FAF0D4' },
      { roleLabel: 'גוון תומך 3', name: 'חול זהוב', hex: '#D4B878' },
      { roleLabel: 'גוון דגש', name: 'ענבר חם', hex: '#C9956A' },
    ],
  },
]

export function getColorScaleForPreference(preference: string, scales: ColorScale[] = colorScales): ColorScale {
  if (preference) {
    for (const scale of scales) {
      const label = COLOR_SCALE_QUESTIONNAIRE[scale.id]?.label
      if (label && preference === label) return scale
    }
    for (const scale of scales) {
      if (scale.questionnaireKeywords.some((keyword) => preference.includes(keyword))) {
        return scale
      }
    }
  }
  return scales[0]
}

export const COLOR_SCALE_QUESTIONNAIRE: Record<
  string,
  { label: string; benefit: string; previewColors?: string[] }
> = {
  'warm-natural': {
    label: 'חמים טבעיים 🪵',
    benefit: 'תחושת בית: פלטת מקרקעת שיוצרת חמימות מיידית וגדלה עם הילד באהבה.',
    previewColors: ['#E9D7BE', '#C8BDAE', '#AEB29B'],
  },
  'calming-blues': {
    label: 'כחולים מרגיעים 🌊',
    benefit: 'לילות שקטים: גוונים קרירים המעודדים ויסות רגשי וסביבת שינה מרגיעה.',
    previewColors: ['#4B7184', '#90B1C0', '#D0DDE3'],
  },
  'fresh-greens': {
    label: 'ירוקים מרעננים 🍃',
    benefit: 'אנרגיה של צמיחה: גוונים שמכניסים חיות וסקרנות לחדר מואר ומלא השראה.',
    previewColors: ['#7CB342', '#9CCC65', '#C5E1A5'],
  },
  'elegant-grays': {
    label: 'אפורים אלגנטיים 🌫️',
    benefit: 'הבחירה החכמה: מראה נקי שיוצר שקט בעין ונותן במה לאישיות של הילד.',
    previewColors: ['#D8D8D6', '#A8AAA9', '#868C8C'],
  },
  'happy-colorful': {
    label: 'צבעוניים שמחים 🌈',
    benefit: 'חגיגה יצירתית: שילוב הרמוני שמעודד חיוניות בלי ליצור עומס ויזואלי.',
    previewColors: ['#98A68F', '#CC9978', '#F3D2A6'],
  },
  'soft-pinks': {
    label: 'ורודים עדינים 🌸',
    benefit: 'רכות וחום: גוונים ורודים שיוצרים חדר חלומי, נעים ומלא אהבה.',
    previewColors: ['#E8B4B8', '#D4939A', '#F5D5DA'],
  },
  'sunny-yellows': {
    label: 'צהובים שמשיים ☀️',
    benefit: 'אור ושמחה: גוונים חמים שמביאים אנרגיה של קיץ, חופש וחיוך.',
    previewColors: ['#F5E6B8', '#E8C878', '#FAF0D4'],
  },
}

export function getQuestionnaireLabelForScale(scale: ColorScale): string {
  return COLOR_SCALE_QUESTIONNAIRE[scale.id]?.label ?? scale.name
}

/** The name the customer picked, without the emoji used on the questionnaire cards. */
export function displayColorScaleName(preference: string): string {
  return preference.replace(/[\s\uFE0F]*\p{Extended_Pictographic}\uFE0F?/gu, '').trim()
}

export function getQuestionnaireOptionsForScales(scales: ColorScale[]) {
  return scales.map((scale) => {
    const meta = COLOR_SCALE_QUESTIONNAIRE[scale.id]
    return {
      scaleId: scale.id,
      name: meta?.label ?? scale.name,
      benefit: meta?.benefit ?? '',
      swatches: scale.colors,
      colors: scale.colors.map((swatch) => swatch.hex),
    }
  })
}

/** The palette step's display (V7 approved screen): Hebrew + English name, order, and named swatches. */
export const PALETTE_DISPLAY: Record<string, { he: string; en: string; order: number; strip?: string[]; swatches?: { he: string; en: string; hex: string }[] }> = {
  'warm-natural': {
    he: 'חמים טבעיים',
    en: 'Natural Warm',
    order: 0,
    strip: ['#F7E8D9', '#EED7C0', '#DABB97', '#C49F78', '#D2D2B7'],
    swatches: [
      { he: 'מרווה', en: 'Sage', hex: '#A9B086' },
      { he: 'חול', en: 'Sand', hex: '#D9C7AF' },
      { he: 'פשתן', en: 'Linen', hex: '#F2E3D0' },
      { he: 'אקליפטוס', en: 'Eucalyptus', hex: '#D9D9C1' },
      { he: 'קפה כהה', en: 'Espresso', hex: '#7A5F44' },
      { he: 'קפה', en: 'Coffee', hex: '#C39C73' },
    ],
  },
  'fresh-greens': { he: 'טבע ירוק', en: 'Green Nature', order: 1, strip: ['#E5E4D3', '#D9D9C3', '#CACBAC', '#B6BA94', '#9BA27B'] },
  'soft-pinks': { he: 'ורודים עדינים', en: 'Soft Pinks', order: 2, strip: ['#F7E4E5', '#F2D9DB', '#E9C9C8', '#E0B9B9', '#D0A09E'] },
  'calming-blues': { he: 'כחולים מרגיעים', en: 'Calming Blues', order: 3 },
  'elegant-grays': { he: 'אפורים אלגנטיים', en: 'Elegant Grays', order: 4 },
  'happy-colorful': { he: 'צבעוניים שמחים', en: 'Happy Colors', order: 5 },
  'sunny-yellows': { he: 'צהובים שמשיים', en: 'Sunny Yellows', order: 6 },
}

/** English names for the swatch names used in the scales (shown under the Hebrew name on the palette step). */
export const SWATCH_ENGLISH: Record<string, string> = {
  'שמנת חמה': 'Warm Cream', 'בז׳ בהיר': 'Light Beige', 'טאופ חם': 'Warm Taupe', 'מרווה מאובקת': 'Dusty Sage', 'בז׳ חם': 'Warm Beige',
  'כחול אבקתי': 'Powder Blue', 'כחול רך': 'Soft Blue', 'כחול בהיר': 'Light Blue', 'שמנת רכה': 'Soft Cream',
  'חאקי בהיר': 'Light Khaki', 'חלוקי נחל': 'Pebble', 'אפור אקליפטוס': 'Eucalyptus Gray', 'ירוק פיסטוק בהיר': 'Light Pistachio', 'ירוק יער כהה': 'Deep Forest',
  'אפור ענן': 'Cloud Gray', 'אפור בהיר': 'Light Gray', 'אפור אבן': 'Stone Gray', 'אפור כחלחל': 'Blue Gray',
  'מרווה': 'Sage', 'מרווה בהירה': 'Light Sage', 'טרקוטה רכה': 'Soft Terracotta', 'אפרסק': 'Peach', 'ורוד אבקתי': 'Powder Pink',
  'ורוד אבקה': 'Powder Rose', 'ורוד ערב': 'Evening Rose', 'שמנת ורדרד': 'Blush Cream', 'ורוד מעושן': 'Smoky Rose', 'ורוד עמוק': 'Deep Rose',
  'צהוב חלמי': 'Pale Yellow', 'חמניה עדינה': 'Soft Sunflower', 'קרם שמש': 'Sun Cream', 'חול זהוב': 'Golden Sand', 'ענבר חם': 'Warm Amber',
}
