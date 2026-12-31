import { getColorScaleForPreference } from '../data/colorScales'
import {
  getAgeGroup,
  getAgeGroupIdForAge,
  catalogAgeForSelection,
  getQuestionnaireThemesForChild,
  themeHasName,
  PACKAGE_AGE_GROUPS,
  type CatalogGender,
  type PackageAgeGroupId,
} from '../data/packageCatalog'

export interface QuestionnaireChild {
  name: string
  age: number
  gender: 'boy' | 'girl' | 'unisex'
  theme: string
  colorPreference: string
  wallDesignOption: string
}

export interface RoomChild {
  name: string
  gender: 'boy' | 'girl' | 'unisex' | ''
  age: number
}

export type AgeChoice =
  | { type: 'child'; childIndex: number }
  | { type: 'bridge'; ageGroupId: PackageAgeGroupId }

export interface QuestionnaireRoom {
  /** Set when designing again for a room the family already bought a package for. */
  roomId?: string
  children: RoomChild[]
  designGender: CatalogGender | ''
  ageChoice: AgeChoice | null
  theme: string
  colorPreference: string
  wallDesignOption: string
}

export type QuestionnaireStep =
  | { kind: 'rooms' }
  | { kind: 'child'; roomIndex: number; childIndex: number }
  | { kind: 'design-gender'; roomIndex: number }
  | { kind: 'design-age'; roomIndex: number }
  | { kind: 'theme'; roomIndex: number }
  | { kind: 'color'; roomIndex: number }
  | { kind: 'wall'; roomIndex: number }

export function emptyRoom(): QuestionnaireRoom {
  return {
    children: [{ name: '', gender: '', age: 5 }],
    designGender: '',
    ageChoice: null,
    theme: '',
    colorPreference: '',
    wallDesignOption: 'paint',
  }
}

export function ageGroupIndex(age: number): number {
  return PACKAGE_AGE_GROUPS.findIndex((group) => group.id === getAgeGroupIdForAge(age))
}

/** Age groups that sit in a full gap between the youngest and oldest child. */
export function bridgeAgeGroups(children: { age: number }[]): PackageAgeGroupId[] {
  if (children.length < 2) return []
  const indexes = children.map((child) => ageGroupIndex(child.age))
  const min = Math.min(...indexes)
  const max = Math.max(...indexes)
  if (max - min < 2) return []
  return PACKAGE_AGE_GROUPS.slice(min + 1, max).map((group) => group.id)
}

/**
 * Shared rooms:
 * - Same catalog age group (e.g. 3 and 5): the collection pool is the same, so the design
 *   follows the room. Source is recorded as ageTrack "shared". All children stay on the order.
 * - Neighbouring but different groups (e.g. 2 and 4): the family picks whose age the design follows.
 * - Ages far apart (e.g. 2 and 6): the room goes straight to the cross-age themes,
 *   which suit the whole range between them.
 */
export function isCrossAgeRoom(room: QuestionnaireRoom): boolean {
  return bridgeAgeGroups(room.children).length > 0
}

/** Shared room whose children all fall in the same catalog age group: either age opens the same collections. */
export function sameCatalogAgeRoom(room: QuestionnaireRoom): boolean {
  if (room.children.length < 2 || isCrossAgeRoom(room)) return false
  const groups = new Set(room.children.map((child) => getAgeGroupIdForAge(child.age)))
  return groups.size === 1
}

export function normalizeRoom(room: QuestionnaireRoom): QuestionnaireRoom {
  let ageChoice = room.ageChoice
  const bridges = bridgeAgeGroups(room.children)
  if (ageChoice?.type === 'child' && !room.children[ageChoice.childIndex]) ageChoice = null
  if (bridges.length > 0) {
    if (ageChoice?.type !== 'bridge' || !bridges.includes(ageChoice.ageGroupId)) {
      ageChoice = { type: 'bridge', ageGroupId: bridges[0] }
    }
  } else if (ageChoice?.type === 'bridge') {
    ageChoice = null
  }
  const next = { ...room, ageChoice }
  return roomThemeStillValid(next) ? next : { ...next, theme: '', colorPreference: '' }
}

/** Child details first, then each room chooses a design gender and, when shared, an age. */
export function buildQuestionnaireSteps(rooms: QuestionnaireRoom[], includeWall = false, knownChildren = false): QuestionnaireStep[] {
  // QA-03: children already known from the family profile (name, gender, age) are not asked again.
  const known = knownChildren && rooms.every((room) => room.children.length > 0 && room.children.every((c) => c.name.trim() && c.gender))
  const steps: QuestionnaireStep[] = known ? [] : [{ kind: 'rooms' }]
  if (!known)
    rooms.forEach((room, roomIndex) => {
      room.children.forEach((_, childIndex) => {
        steps.push({ kind: 'child', roomIndex, childIndex })
      })
    })
  rooms.forEach((room, roomIndex) => {
    steps.push({ kind: 'design-gender', roomIndex })
    if (room.children.length > 1 && !isCrossAgeRoom(room) && !sameCatalogAgeRoom(room)) steps.push({ kind: 'design-age', roomIndex })
    steps.push({ kind: 'theme', roomIndex })
    steps.push({ kind: 'color', roomIndex })
    if(includeWall) steps.push({ kind: 'wall', roomIndex })
  })
  return steps
}

/** The package follows the gender and age chosen for the room, not each child's own details. */
export function roomDesignProfile(room: QuestionnaireRoom): { gender: CatalogGender; age: number } {
  const gender: CatalogGender = room.designGender || 'unisex'
  if (room.ageChoice?.type === 'child') {
    const child = room.children[room.ageChoice.childIndex]
    if (child) return { gender, age: child.age }
  }
  if (room.ageChoice?.type === 'bridge') {
    return { gender, age: getAgeGroup(room.ageChoice.ageGroupId).range[0] || 1 }
  }
  if (room.children.length === 1) return { gender, age: room.children[0].age }
  const oldest = room.children.reduce(
    (lead, child) => (child.age > lead.age ? child : lead),
    room.children[0],
  )
  return { gender, age: oldest?.age || 5 }
}

export function roomThemeStillValid(room: QuestionnaireRoom): boolean {
  if (!room.theme) return false
  const profile = roomDesignProfile(room)
  return getQuestionnaireThemesForChild(profile.gender, profile.age).some((theme) => themeHasName(theme, room.theme))
}

export function formatRoomNames(children: { name: string }[]): string {
  const names = children.map((child) => child.name.trim()).filter(Boolean)
  if (names.length === 0) return 'החדר'
  if (names.length === 1) return names[0]
  return `${names.slice(0, -1).join(', ')} ו${names[names.length - 1]}`
}

/** Fallback only — the server price (admin settings) is what customers are charged and shown. */
export const ROOM_PACKAGE_PRICE = 540
export const INSTALLMENT_COUNT = 6
export const SHOW_PACKAGE_PRICE = true

/** Discount on every extra room in the same order — must match the server (design-back src/lib/pricing.js). */
export const EXTRA_ROOM_DISCOUNT_PERCENT = 15
/** A new design for a room the family already has (My next room). */
export const UPGRADE_DISCOUNT_PERCENT = 10
/** A real additional room bought later by a returning customer. */
export const RETURNING_ROOM_DISCOUNT_PERCENT = 5

export function roomPackagePrice(basePrice: number, roomIndex: number): number {
  return roomIndex === 0 ? basePrice : Math.round(basePrice * (1 - EXTRA_ROOM_DISCOUNT_PERCENT / 100))
}

export function installmentAmount(total: number): number {
  return Math.round((total / INSTALLMENT_COUNT) * 100) / 100
}

/** "540", "85.50": agorot are shown only when there are any, always with two digits. */
export const amountText = (value: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })

/** Shown next to every "per month" price, so six payments are not read as a membership fee. */
export const INSTALLMENTS_NOTE = `רכישה חד־פעמית בפריסה ל־${INSTALLMENT_COUNT} תשלומים, לא מינוי חודשי.`

export function parseRoomsParam(raw: string | null): QuestionnaireRoom[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as QuestionnaireRoom[]
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    return parsed
  } catch {
    return null
  }
}

export {
  getQuestionnaireThemesForChild,
  getAgeGroupIdForAge,
  type CatalogGender,
} from '../data/packageCatalog'

export { filterColorScalesForChild } from '../data/themeColorScales'

/** Room fields the server stores for statistics, archive and future "extra packages". */
export function roomOrderMeta(room: QuestionnaireRoom) {
  const profile = roomDesignProfile(room)
  return {
    designGender: profile.gender,
    designAge: profile.age,
    ageGroup: room.ageChoice?.type === 'bridge' ? room.ageChoice.ageGroupId : catalogAgeForSelection(profile.gender,profile.age,room.theme),
    ageTrack: (room.ageChoice?.type === 'bridge' ? 'cross-age' : sameCatalogAgeRoom(room) ? 'shared' : 'child') as 'child' | 'cross-age' | 'shared',
  }
}

export function wallDesignLabel(option: string): string {
  if (option === 'paint') return 'קיר מרכזי בצביעה'
  if (option === 'covering') return 'חיפוי קיר דקורטיבי'
  return 'לא נבחר'
}

export function genderLabel(gender: string): string {
  if (gender === 'boy') return 'בן'
  if (gender === 'girl') return 'בת'
  return 'ניטרלי'
}

export function getColorPaletteFromName(colorName: string): string[] {
  const scale = getColorScaleForPreference(colorName)
  return scale.colors.map((swatch) => swatch.hex)
}

/** The real price after a club discount, for the offers (the server decides the charged amount). QA-04: 486 / 513 / 459. */
export const priceAfter = (percent: number) => Math.round(ROOM_PACKAGE_PRICE * (1 - percent / 100))
export const offerPriceText = (percent: number) => `${priceAfter(percent)} ₪ במקום ${ROOM_PACKAGE_PRICE} ₪`
