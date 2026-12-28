import { useData } from '../../contexts/DataContext'
import type { ThemePackage } from '../../data/themePackages'
import type { ChildInfo } from '../../utils/auth'
import { CollectionTeaser } from './CollectionTeaser'
import { resolveRoomTeaser } from './teaser'

/** A bought room as the approved cards show it: the picture of its collection. Without one, the room's own picture. */
export function RoomCollectionImage({ pkg, entry, frozen, fallback, className }: { pkg: ThemePackage; entry?: ChildInfo; /** The teaser kept with the purchase. */ frozen?: string; fallback: string; className?: string }) {
  const data = useData()
  if (data.loading) return <span className={`room-collection-wait ${className || ''}`} aria-hidden="true" />
  const gender = (['boy', 'girl', 'unisex'] as const).find((g) => g === pkg.gender) ?? 'unisex'
  const live = resolveRoomTeaser(
    { gender, age: entry?.age ?? pkg.ageRange?.[0] ?? 4, theme: entry?.theme || pkg.theme || pkg.name, colorPreference: entry?.colorPreference || '', wall: entry?.wallDesignOption, package: pkg },
    data,
  )
  const teaser = frozen && frozen !== live.image ? { ...live, image: frozen, namePlate: false } : live
  if (teaser.image) return <CollectionTeaser teaser={teaser} alt={teaser.themeName} width={700} className={className} />
  return fallback ? <img className={className} src={fallback} alt={teaser.themeName} /> : <span className={`room-collection-wait ${className || ''}`} aria-hidden="true" />
}
