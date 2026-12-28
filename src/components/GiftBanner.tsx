import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'
import { getPendingVoucher } from '../utils/tracking'

type Gift = { valid: boolean; packagesCount?: number; packagesRemaining?: number; giverName?: string }

/** The top line a gift recipient sees: which gift this is and what happens with it. Never a price. */
export function GiftLine({ gift, next }: { gift: Gift; next: string }) {
  const count = gift.packagesRemaining || gift.packagesCount || 1
  return (
    <p role="status" data-gift-banner className="bg-[#7A5F44] px-4 py-3 text-center text-[15px] leading-6 text-white">
      <strong className="font-medium">
        {count === 1 ? 'חבילת עיצוב אחת מחכה לכם במתנה' : `${count} חבילות עיצוב מחכות לכם במתנה`}
        {gift.giverName ? <> מ<bdi>{/^[א-ת]/.test(gift.giverName) ? '' : '־'}{gift.giverName}</bdi></> : null}
      </strong>
      <span className="block text-[14px]">{next}</span>
    </p>
  )
}

/** Shown along the questionnaire when the visitor came from a gift that is still valid. */
export function GiftBanner() {
  const [gift, setGift] = useState<Gift | null>(null)
  useEffect(() => {
    const code = getPendingVoucher()
    if (!code) return
    let active = true
    apiFetch<Gift>(`/api/vouchers/${encodeURIComponent(code)}`, { auth: false }).then((g) => { if (active && g.valid) setGift(g) }).catch(() => {})
    return () => { active = false }
  }, [])
  return gift ? <GiftLine gift={gift} next="השובר שמור, ויתווסף להזמנה באופן אוטומטי." /> : null
}
