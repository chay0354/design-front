import type { Board, PlanItem } from './model'
import { blank } from './model'

/**
 * Enchanted Woodland as listed in the approved sketch: the items to find, not products. The sketch has no link, price
 * or size for any of them, so each line stays open until the designer connects a real approved library product.
 * `concept` marks the alternatives the sketch itself labels "concept only".
 */
const woodland: Omit<PlanItem, 'id'>[] = [
  { name: 'תמונות עופר וארנב', category: 'תמונות' },
  { name: 'מדבקות קיר עלים ירוקים', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'מנורת תקרה עלי כותרת', category: 'מנורה', supplier: 'AliExpress' },
  { name: 'שטיח וינטג׳ פרסי ירקרק', category: 'שטיח' },
  { name: 'כילת משחק בגוון טבעי', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'בית פטרייה מקש', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'זוג מדפי ראטן מדורגים', category: 'מדף' },
  { name: 'מנורת שולחן ראטן טבעי', category: 'מנורה', supplier: 'AliExpress' },
  { name: 'ארנב קטיפה מתולתלת', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'בובת עופר', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'ינשוף מיני', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'כיתוב קיר', category: 'אביזרים' },
  { name: 'כרית קפיברה', category: 'אביזרים' },
  { name: 'מנורת פטרייה דקורטיבית', category: 'מנורה' },
  { name: 'סל חבל טבעי · L', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'זוג סלי קש מלבניים', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'קוביות עץ עם שם הילד', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'קשתות עץ מונטסוריות', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'עציץ מלאכותי · K', category: 'אביזרים', supplier: 'AliExpress' },
  { name: 'מסגרת RÖDALM · 40×50', category: 'תמונות', supplier: 'IKEA' },
  { name: 'מדף אלון LACK · 110×26', category: 'מדף', supplier: 'IKEA' },
  { name: 'חבילת צביעה ONE WALL', category: 'צבע קיר', supplier: 'נירלט' },
  { name: 'כורסה ROCKSJÖN', category: 'ריהוט', supplier: 'IKEA' },
  { name: 'שידת לילה TONSTAD', category: 'ריהוט', supplier: 'IKEA' },
  { name: 'שידת החתלה Alma', category: 'ריהוט', supplier: 'Nalla' },
  { name: 'אהיל עץ ולבן מקופל', category: 'מנורה', alt: true, concept: true },
  { name: 'ראטן דו־שכבתי', category: 'מנורה', alt: true, concept: true },
  { name: 'שטיח יוטה עגול', category: 'שטיח', alt: true, concept: true },
  { name: 'שטיח בוטני מסולסל', category: 'שטיח', alt: true, concept: true },
  { name: 'תמונות שועל וארנב', category: 'תמונות', alt: true },
  { name: 'שלישיית איורי יער', category: 'תמונות', alt: true },
]

export const WOODLAND = 'Enchanted Woodland'
export function woodlandBoard(): Board {
  return {
    ...blank(),
    name: WOODLAND,
    concept: 'חיות יער קסומות, וינטג׳',
    scale: 'soft-pinks',
    wallLayout: 'PD-W01',
    cornice: true,
    composition: 'C02',
    plan: woodland.map((item) => ({ ...item, id: crypto.randomUUID() })),
  }
}
