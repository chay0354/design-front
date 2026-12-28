import type { CatalogGender, PackageAgeGroupId } from './packageCatalog'
import { catalogAgeForSelection, findCatalogThemeByName } from './packageCatalog'
import catalog from './designPackageImages.json'
import { getThemeMedia, renderFor, teaserFor } from './themeMedia'
import { normalizeWall } from './themeProducts'
import { catalogPathForPackageId, parseCatalogVariantId, parseVariantId } from '../utils/packageVariants'

export interface DesignPackageImages {
  teaser: string
  hero: string
  gallery: string[]
}

const EMPTY: DesignPackageImages = { teaser: '', hero: '', gallery: [] }

type Manifest = Record<string, { teaser?: string; hero?: string; gallery?: string[] }>

const MANIFEST = catalog as Manifest

function key(
  gender: CatalogGender,
  ageId: PackageAgeGroupId,
  themeId: string,
  colorScaleId: string,
) {
  return `${gender}:${ageId}:${themeId}:${colorScaleId}`
}

function readBucket(id: string): DesignPackageImages {
  const row = MANIFEST[id]
  if (!row) return { ...EMPTY, gallery: [] }
  return {
    teaser: row.teaser ?? '',
    hero: row.hero ?? '',
    gallery: row.gallery ?? [],
  }
}

function mergeImages(primary: DesignPackageImages, fallback: DesignPackageImages): DesignPackageImages {
  const gallery = primary.gallery.length > 0 ? primary.gallery : fallback.gallery
  const teaser = primary.teaser || fallback.teaser
  const hero = primary.hero || fallback.hero
  return separateImages({ teaser, hero, gallery })
}

export function resolveDesignPackageImages(
  gender: CatalogGender,
  ageId: PackageAgeGroupId,
  themeId: string,
  colorScaleId?: string,
  wall?: string,
): DesignPackageImages {
  const shared = readBucket(key(gender, ageId, themeId, 'shared'))
  if (!colorScaleId) return mergeImages(shared, EMPTY)
  const bundled = mergeImages(readBucket(key(gender, ageId, themeId, colorScaleId)), shared)
  // Images uploaded in the admin (per color scale × wall type) win over the bundled ones.
  const uploaded = getThemeMedia(gender, ageId, themeId)
  if (!uploaded) return bundled
  const wallType = normalizeWall(wall)
  const render = renderFor(uploaded, colorScaleId, wallType)
  const teaser = teaserFor(uploaded, colorScaleId, wallType) || bundled.teaser
  return separateImages(render
    ? { teaser, hero: render.hero, gallery: render.gallery }
    : { ...bundled, teaser })
}

export function resolveDesignPackageImagesForSelection(
  gender: CatalogGender,
  age: number,
  themeName?: string,
  colorScaleId?: string,
  wall?: string,
): DesignPackageImages {
  if (!themeName) return { ...EMPTY, gallery: [] }
  // A teenager may choose from the 6-10 collection, so the pictures follow the collection and not only the age.
  const ageId = catalogAgeForSelection(gender, age, themeName)
  const theme = findCatalogThemeByName(gender, age, themeName)
  if (!theme) return { ...EMPTY, gallery: [] }
  return resolveDesignPackageImages(gender, ageId, theme.id, colorScaleId, wall)
}

export function resolveDesignPackageImagesForPackage(
  packageId: string,
  fallback?: { gender?: CatalogGender; age?: number; themeName?: string; colorScaleId?: string; wall?: string },
): DesignPackageImages {
  const catalog = parseCatalogVariantId(packageId)
  if (catalog) {
    return resolveDesignPackageImages(
      catalog.gender,
      catalog.ageId,
      catalog.themeId,
      catalog.colorScaleId,
      fallback?.wall,
    )
  }

  const path = catalogPathForPackageId(packageId)
  if (path) {
    const legacy = parseCatalogVariantId(packageId) ? null : parseVariantId(packageId)
    return resolveDesignPackageImages(
      path.gender,
      path.ageId,
      path.themeId,
      legacy?.colorScaleId ?? fallback?.colorScaleId,
      fallback?.wall,
    )
  }

  if (fallback?.gender && fallback.age && fallback.themeName) {
    return resolveDesignPackageImagesForSelection(
      fallback.gender,
      fallback.age,
      fallback.themeName,
      fallback.colorScaleId,
      fallback.wall,
    )
  }

  return { ...EMPTY, gallery: [] }
}

export function hasDesignPackageImages(images: DesignPackageImages): boolean {
  return Boolean(images.teaser || images.hero || images.gallery.length)
}

function isCollageTeaser(url: string): boolean {
  return /\/teaser-/.test(url)
}

/** Never use a teaser as a room image, including legacy duplicate assignments. */
function separateImages(images: DesignPackageImages): DesignPackageImages {
  const isRoom = (url: string) => Boolean(url) && url !== images.teaser && !isCollageTeaser(url) && !/\/other-/.test(url)
  const roomUrls = [images.hero, ...images.gallery].filter(isRoom)
  const teaser = roomUrls.includes(images.teaser) || /\/(?:room|hero)-/.test(images.teaser) ? '' : images.teaser
  return { teaser, hero: isRoom(images.hero) ? images.hero : '', gallery: images.gallery.filter(isRoom) }
}

/** One room photo; never a teaser. */
export function previewRoomImage(images: DesignPackageImages): string {
  const clean = separateImages(images)
  const photos = [clean.hero, ...clean.gallery].filter(Boolean)
  const namedRoom = photos.find((url) => /\/(?:room|hero)-/.test(url))
  return namedRoom || photos[0] || ''
}

/** The images bundled with the site for a version (before admin uploads) — for the readiness table. */
export function bundledDesignImages(gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, colorScaleId: string): DesignPackageImages {
  return mergeImages(readBucket(key(gender, ageId, themeId, colorScaleId)), readBucket(key(gender, ageId, themeId, 'shared')))
}
