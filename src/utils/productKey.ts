/**
 * The same product behind different links: AliExpress item id (any country site,
 * tracking parameters), IKEA article number, otherwise host + path.
 * Mirrors design-back/src/lib/productInfo.js productKey.
 */
export function productKey(url: string): string {
  const value = String(url || '').trim()
  const ali = value.match(/aliexpress\.[a-z.]+\/item\/(\d+)\.html/i) || value.match(/[?&](?:productId|itemId)=(\d{6,})/i)
  if (ali) return `aliexpress:${ali[1]}`
  const ikea = value.match(/ikea\.com\/.*?(\d{8})(?:\/|$|\?|#)/i)
  if (ikea) return `ikea:${ikea[1]}`
  try {
    const parsed = new URL(value)
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch {
    return value.toLowerCase()
  }
}
