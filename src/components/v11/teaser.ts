import { useData } from '../../contexts/DataContext'
import { colorScaleDescription, displayColorScaleName } from '../../data/colorScales'
import { previewRoomImage, resolveDesignPackageImagesForSelection } from '../../data/designPackageImages'
import { currentThemeName, themeEnglishName, type CatalogGender } from '../../data/packageCatalog'
import type { ThemePackage } from '../../data/themePackages'
import { isVideoUrl } from '../../utils/media'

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
  const { getPackageContent, getColorScaleForPreference } = useData()
  const content = getPackageContent(input.package.id)
  const colorScale = getColorScaleForPreference(input.colorPreference)
  const design = resolveDesignPackageImagesForSelection(input.gender, input.age, input.theme, colorScale.id, input.wall)
  const themeName = input.theme ? currentThemeName(input.theme) : input.package.theme || input.package.name
  const fallback = previewRoomImage(design) || content?.heroImage || input.package.heroImage
  const image = design.teaser || (fallback && !isVideoUrl(fallback) ? fallback : '')
  return {
    image,
    themeName,
    themeNameEn: themeEnglishName(themeName),
    scaleName: displayColorScaleName(input.colorPreference) || colorScale.name,
    description: colorScaleDescription(colorScale),
    colors: colorScale.colors.slice(0, 5).map((color) => color.hex),
  }
}
