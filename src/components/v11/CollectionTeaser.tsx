import { sizedImage } from '../../utils/sizedImage'
import { SafeImage } from './SafeImage'
import type { RoomTeaser } from './teaser'

/** The name plate of a collection. The names come from the catalog, so a new name updates every cover by itself. */
function CoverCard({ teaser }: { teaser: RoomTeaser }) {
  return (
    <span className="cover-card" aria-hidden="true">
      <small dir="ltr">THE COLLECTION</small>
      {teaser.themeNameEn && <b dir="ltr" lang="en">{teaser.themeNameEn}</b>}
      <span>{teaser.themeName}</span>
    </span>
  )
}

/** The cover of a collection that has no picture yet: its names on the six colours of the room. */
function CollectionCover({ teaser, className = '' }: { teaser: RoomTeaser; className?: string }) {
  return (
    <span className={`collection-cover ${className}`} data-collection-cover role="img" aria-label={teaser.themeName}>
      <span className="cover-colors" aria-hidden="true">
        {teaser.colors.slice(0, 6).map((hex, index) => (
          <i key={`${hex}-${index}`} style={{ background: hex }} />
        ))}
      </span>
      <CoverCard teaser={teaser} />
    </span>
  )
}

/**
 * The teaser of a collection. Teasers made in the builder carry no text, so the name plate is drawn over them from
 * the catalog; earlier teasers have the name printed in the picture and are shown as they are.
 */
export function CollectionTeaser({
  teaser,
  alt,
  className = '',
  width,
  quality = 72,
  fetchPriority,
}: {
  teaser: RoomTeaser
  alt: string
  className?: string
  width: number
  quality?: number
  fetchPriority?: 'high' | 'low' | 'auto'
}) {
  const cover = <CollectionCover teaser={teaser} className={className} />
  const image = (
    <SafeImage
      alt={alt}
      className={teaser.namePlate ? '' : className}
      fetchPriority={fetchPriority}
      sources={teaser.image ? [sizedImage(teaser.image, width, quality), teaser.image] : []}
      fallback={cover}
    />
  )
  if (!teaser.image || !teaser.namePlate) return image
  return (
    <span className={`collection-cover pictured ${className}`} data-name-plate>
      {image}
      <CoverCard teaser={teaser} />
    </span>
  )
}
