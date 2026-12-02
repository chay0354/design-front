import type { ThemeShoppingItem } from '../data/themePackages'
import { apiUrl } from './api'
import { apiFetch } from './backend'

/**
 * Affiliate links: each product keeps its original link and, when converted,
 * the affiliate link made for it (affiliateFor = the link it was made from, so a
 * changed link is converted again automatically).
 */

export type AffiliateStatus = 'converted' | 'not_eligible' | 'error' | 'no_program' | 'not_configured'

export interface AffiliateResult {
  url: string
  status: AffiliateStatus
  affiliateLink: string
  message: string
}

export const AFFILIATE_LABEL: Record<AffiliateStatus, { text: string; tone: string }> = {
  converted: { text: 'אפיליאייט ✓', tone: 'bg-[#EEF3E8] text-[#55634A]' },
  not_eligible: { text: 'לא מזכה בעמלה', tone: 'bg-[#F3EEE8] text-[#6B6158]' },
  error: { text: 'תקלה בהמרה', tone: 'bg-[#F7ECEC] text-[#A05A5A]' },
  no_program: { text: 'ספק ללא תוכנית אפיליאייט', tone: 'bg-[#F3EEE8] text-[#8B8178]' },
  not_configured: { text: 'אפיליאייט לא מחובר', tone: 'bg-[#F3EEE8] text-[#8B8178]' },
}

/** The link's affiliate state, or null when it was not converted for its current link. */
export function affiliateStateOf(item: ThemeShoppingItem): AffiliateStatus | null {
  const link = item.link?.trim()
  if (!link || item.affiliateFor !== link || !item.affiliateStatus) return null
  return item.affiliateStatus as AffiliateStatus
}

const needsConversion = (item: ThemeShoppingItem) => {
  const link = item.link?.trim()
  return Boolean(link && /^https?:\/\//i.test(link) && item.affiliateFor !== link)
}

/**
 * Converts the links that changed or were never converted, and returns a function
 * that puts the results on an item. Nothing changes while the account is not connected.
 */
export async function convertForItems(items: ThemeShoppingItem[]): Promise<<T extends ThemeShoppingItem>(item: T) => T> {
  const urls = [...new Set(items.filter(needsConversion).map((i) => i.link.trim()))]
  if (!urls.length) return (item) => item
  const { results } = await apiFetch<{ results: AffiliateResult[] }>('/api/admin/affiliate/convert', { body: { urls } })
  const byUrl = new Map(results.map((r) => [r.url, r]))
  return (item) => {
    const r = needsConversion(item) ? byUrl.get(item.link.trim()) : undefined
    if (!r || r.status === 'not_configured') return item
    return { ...item, affiliateFor: r.url, affiliateStatus: r.status, affiliateLink: r.affiliateLink, affiliateMessage: r.message }
  }
}

/** The link customers get: the affiliate one when it was made for the current link. */
export function customerLink(item: ThemeShoppingItem): string {
  return affiliateStateOf(item) === 'converted' && item.affiliateLink ? item.affiliateLink : item.link
}

/** Through the site, so clicks are counted per product and package before reaching the shop. */
export function trackedLink(item: ThemeShoppingItem, packageId: string): string {
  const url = customerLink(item)
  const params = new URLSearchParams({ u: url, p: packageId, n: item.name })
  return apiUrl(`/api/go?${params.toString()}`)
}
