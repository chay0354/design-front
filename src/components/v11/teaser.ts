import { useData } from '../../contexts/DataContext'
import { colorScaleDescription, displayColorScaleName, displayPaletteHexes } from '../../data/colorScales'
import { resolveDesignPackageImagesForSelection } from '../../data/designPackageImages'
import { catalogAgeForSelection, currentThemeName, englishNameOf, findCatalogThemeByName, themeEnglishName, themeIdForName, type CatalogGender } from '../../data/packageCatalog'
import { exactPalette, hasNamePlate, renderKey } from '../../data/themeMedia'
import { normalizeWall } from '../../data/themeProducts'
import type { ThemePackage } from '../../data/themePackages'

export interface TeaserInput {
  gender: CatalogGender
  age: number
  theme: string
  colorPreference: string
  wall?: string
  package: ThemePackage
}

/** What a family may see of a room before buying: the teaser picture, theme and palette (never the full room). */
export function useRoomTeaser(input: TeaserInput) {
  return resolveRoomTeaser(input, useData())
}

export function resolveRoomTeaser(input: TeaserInput, { getColorScaleForPreference, getThemeMediaFor }: Pick<ReturnType<typeof useData>, 'getColorScaleForPreference' | 'getThemeMediaFor'>) {
  const colorScale = getColorScaleForPreference(input.colorPreference)
  const design = resolveDesignPackageImagesForSelection(input.gender, input.age, input.theme, colorScale.id, input.wall)
  const themeName = input.theme ? currentThemeName(input.theme) : input.package.theme || input.package.name
  // Before purchase only the teaser is shown — never a room render, even when the teaser is missing.
  const image = design.teaser
  // One source for the whole site: the names from the catalog, the picture and the colours from the theme's own media.
  const theme = findCatalogThemeByName(input.gender, input.age, themeName)
  const themeId = theme?.id ?? themeIdForName(themeName)
  const media = themeId ? getThemeMediaFor(input.gender, catalogAgeForSelection(input.gender, input.age, themeName), themeId) : undefined
  const details = media?.roomDetails?.[renderKey(colorScale.id, normalizeWall(input.wall || 'paint'))]
  return {
    image,
    themeName,
    themeNameEn: englishNameOf(theme) || themeEnglishName(themeName) || input.package.englishName || '',
    scaleName: displayColorScaleName(input.colorPreference) || colorScale.name,
    description: colorScaleDescription(colorScale),
    colors: exactPalette(details) ?? displayPaletteHexes(colorScale.id, colorScale.colors.map((color) => color.hex)),
    /** The picture came from the builder without text: the name plate is drawn over it. */
    namePlate: Boolean(image) && hasNamePlate(media, image),
  }
}

export type RoomTeaser = ReturnType<typeof resolveRoomTeaser>
