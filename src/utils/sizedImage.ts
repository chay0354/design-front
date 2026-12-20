const PUBLIC_OBJECT = /^(https:\/\/[^/]+\.supabase\.co\/storage\/v1\/)object\/public\/([^?]+\.(?:jpe?g|png|webp))(?:\?.*)?$/i

/** A resized copy of an uploaded image (Supabase image transforms); other URLs are returned as is. */
export function sizedImage(url: string, width: number, quality = 70): string {
  const match = url ? PUBLIC_OBJECT.exec(url) : null
  if (!match) return url
  return `${match[1]}render/image/public/${match[2]}?width=${width}&quality=${quality}&resize=contain`
}
