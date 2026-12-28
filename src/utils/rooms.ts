import { firstPicture } from './media'
import type { PackageContent } from '../contexts/DataContext'
import type { ThemePackage } from '../data/themePackages'
import { getChildPackageEntries, getYearsSincePurchase, type ChildInfo, type ChildPackageEntry, type User } from './auth'
import { formatRoomNames } from './questionnaire'

export interface RoomKid {
  name: string
  age: number
  gender: string
  /** YYYY-MM-DD; when known, the age is always derived from it (My Family V3). */
  birthDate?: string
  /** Without a birth date: the day `age` was true, when it is not the day the room was bought. */
  ageAt?: string
}

/** Whole years from a YYYY-MM-DD birth date to today, or null when the date is missing or invalid. */
export function ageFromBirthDate(value?: string, today = new Date()): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  const born = new Date(y, m - 1, d)
  if (born.getFullYear() !== y || born.getMonth() !== m - 1 || born.getDate() !== d || born > today) return null
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age
}

const BIRTH_DATES = 'pd-new-kid-birth-dates'
/** A birth date typed in My Family waits in this tab until the purchase; it is never put in a page address. */
export function rememberBirthDates(kids: { name: string; birthDate?: string }[]) {
  try {
    sessionStorage.setItem(BIRTH_DATES, JSON.stringify(Object.fromEntries(kids.flatMap((k) => (k.birthDate ? [[k.name.trim(), k.birthDate]] : [])))))
  } catch {
    // the age still goes with the order
  }
}
/** The remembered birth date of this child, unless the age was changed in the questionnaire. */
export function rememberedBirthDate(name: string, age: number): { birthDate?: string } {
  try {
    const birthDate = JSON.parse(sessionStorage.getItem(BIRTH_DATES) || '{}')[name.trim()]
    return typeof birthDate === 'string' && ageFromBirthDate(birthDate) === age ? { birthDate } : {}
  } catch {
    return {}
  }
}

/** One room in the personal area: its children, the package it has now, and the packages it had before. */
export interface AccountRoom {
  key: string
  roomId?: string
  kids: RoomKid[]
  /** "אייר וטל" */
  names: string
  pkg: ThemePackage
  entry: ChildInfo
  archived: ChildPackageEntry[]
}

export function roomKey(child: ChildInfo): string {
  return child.roomId || `${child.name}|${child.packageId}|${child.purchaseDate}`
}

/** The room's own My Room Story page. */
export const roomStoryPath = (key: string) => `/room-story/${encodeURIComponent(key)}`

/** The purchase a room's story belongs to: the room's current design, or its latest one when all are archived. */
export function storyEntry(children: ChildInfo[], key: string): ChildInfo | undefined {
  const own = children.filter((child) => roomKey(child) === key).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
  return own.find((child) => !child.archivedAt) ?? own[0]
}

/** Purchases made before the room model stored one child per entry. */
export function roomKids(child: ChildInfo): RoomKid[] {
  if (child.roomChildren?.length) return child.roomChildren
  return [{ name: child.name, age: child.age, gender: child.gender || '' }]
}

/** The child's age on an earlier day (when a package was bought). */
export function kidAgeAt(kid: RoomKid, iso: string): number {
  const fromBirth = ageFromBirthDate(kid.birthDate, new Date(iso))
  if (fromBirth !== null) return fromBirth
  if (!kid.ageAt || kid.ageAt <= iso) return kid.age
  return Math.max(0, Math.floor(kid.age - (Date.parse(kid.ageAt) - Date.parse(iso)) / (365 * 24 * 60 * 60 * 1000)))
}

/** Who the package was bought for, with their ages on that day (never today's children or ages). */
export function kidsAtPurchase(child: ChildInfo): RoomKid[] {
  return (child.purchasedFor?.length ? child.purchasedFor : roomKids(child)).map((kid) => ({ ...kid, age: kidAgeAt(kid, child.purchaseDate) }))
}

/** Same child: by name, and by birth date when both sides know it. */
export const sameKid = (a: { name: string; birthDate?: string }, b: { name: string; birthDate?: string }) =>
  a.name.trim() === b.name.trim() && (!a.birthDate || !b.birthDate || a.birthDate === b.birthDate)

/** The room's current purchase, or its last one when all its designs are in the archive. */
export function latestEntry(children: ChildInfo[], roomId: string): ChildInfo | undefined {
  const own = children.filter((child) => child.roomId === roomId)
  return (
    own.filter((c) => !c.archivedAt).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))[0] ??
    own.sort((a, b) => (b.archivedAt || '').localeCompare(a.archivedAt || '') || b.purchaseDate.localeCompare(a.purchaseDate))[0]
  )
}

/** The children a room without an active design is still waiting for: not moved to another room and not removed from management. */
export function waitingKids(user: User, child: ChildInfo): RoomKid[] {
  const active = user.children.filter((c) => !c.archivedAt && c.roomId !== child.roomId).flatMap(roomKids)
  const removed = (user.family || []).filter((m) => m.removedAt)
  return roomKids(child).filter((kid) => ![...active, ...removed].some((other) => sameKid(other, kid)))
}

export function kidAgeToday(kid: RoomKid, purchaseDate: string): number {
  const fromBirth = ageFromBirthDate(kid.birthDate)
  if (fromBirth !== null) return fromBirth
  return Math.floor(kid.age + getYearsSincePurchase(kid.ageAt || purchaseDate))
}

export function getAccountRooms(
  user: User,
  packages: ThemePackage[],
  getPackageById: (id: string) => ThemePackage | undefined,
): AccountRoom[] {
  const entries = getChildPackageEntries(user, packages, getPackageById)
  const archived = entries.filter((entry) => entry.child.archivedAt)
  return entries
    .filter((entry) => !entry.child.archivedAt)
    .map(({ child, pkg }) => {
      const kids = roomKids(child)
      return {
        key: roomKey(child),
        roomId: child.roomId,
        kids,
        names: formatRoomNames(kids),
        pkg,
        entry: child,
        archived: child.roomId
          ? archived
              .filter((old) => old.child.roomId === child.roomId)
              .sort((a, b) => b.child.purchaseDate.localeCompare(a.child.purchaseDate))
          : [],
      }
    })
}

/** Every room in the order already belongs to this family: a new design for it (10%, saved details, two checkout steps). */
export function isRenewalOrder(rooms: { roomId?: string }[] | null, user: User | null): boolean {
  if (!rooms?.length || !user) return false
  return rooms.every((room) => Boolean(room.roomId) && user.children.some((child) => child.roomId === room.roomId))
}

export function packageThemeName(room: Pick<AccountRoom, 'entry' | 'pkg'>): string {
  return room.entry.theme || room.pkg.name
}

export function packagePath(room: Pick<AccountRoom, 'key' | 'pkg'>): string {
  return `/package/${room.pkg.id}?room=${encodeURIComponent(room.key)}`
}

export const FALLBACK_ROOM_IMAGE = '/assets/hero-background.jpg'

export function packagePreviewImage(content: PackageContent | null): string {
  if (!content) return FALLBACK_ROOM_IMAGE
  // Videos can be uploaded as the package's design media, but these places need a still picture.
  return firstPicture(content.heroImage, ...content.galleryImages) || FALLBACK_ROOM_IMAGE
}

/** Hebrew pronoun for the room's children: "לו" / "לה" / "להם". */
export function kidsPronoun(kids: RoomKid[], forms: { boy: string; girl: string; many: string }): string {
  if (kids.length !== 1) return forms.many
  return kids[0].gender === 'girl' ? forms.girl : forms.boy
}

export function ageRangeLabel(pkg: ThemePackage): string {
  const [min, max] = pkg.ageRange
  return `${min}–${max}`
}

/** "New design for this room": the questionnaire starts with these rooms' children. */
export function redesignPath(roomIds: string[]): string {
  const ids = roomIds.filter(Boolean)
  return ids.length ? `/questionnaire?roomId=${ids.map(encodeURIComponent).join(',')}` : '/questionnaire'
}
