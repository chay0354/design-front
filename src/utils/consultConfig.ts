import { useSyncExternalStore } from 'react'
import { apiFetch } from './backend'

/**
 * Whether the personal consult service is on (admin › ייעוץ אישי, the master switch), for every place on
 * the site whose wording depends on it. `null` until known, so a page can wait instead of showing the
 * wrong version for a moment.
 */
export interface ConsultPublicConfig {
  enabled: boolean
  price: number
  meetingMinutes: number
  eligibilityDays: number
}

let config: ConsultPublicConfig | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function load() {
  loading ??= apiFetch<ConsultPublicConfig>('/api/consult/config', { auth: false })
    .then((value) => {
      config = { ...value, enabled: value?.enabled === true }
    })
    .catch(() => {
      // Unknown → treat as off: no mention of a service that might not be offered.
      config = { enabled: false, price: 0, meetingMinutes: 0, eligibilityDays: 0 }
    })
    .finally(() => {
      loading = null
      for (const listener of listeners) listener()
    })
}

export function useConsultConfig(): ConsultPublicConfig | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      if (!config) load()
      return () => listeners.delete(listener)
    },
    () => config,
  )
}

/** The first purchase confirmation, as worded for the current state of the consult service. */
export function designModelConsent(consultEnabled: boolean) {
  return consultEnabled
    ? 'ידוע לי כי החבילה מיועדת ליישום עצמאי וכוללת הדמיות, הנחיות וקישורים לרכישה. למעוניינים בהכוונה נוספת, ייעוץ אישי זמין לרכישה בנפרד באזור האישי. הפריטים אינם כלולים במחיר והאחריות למוצרים ולהזמנות היא של הספקים.'
    : 'ידוע לי כי החבילה מיועדת ליישום עצמאי וכוללת הדמיות, הנחיות וקישורים לרכישה. הפריטים אינם כלולים במחיר והאחריות למוצרים ולהזמנות היא של הספקים.'
}

export const TERMS_CONSENT =
  'ידוע לי כי החבילה מוגנת בזכויות יוצרים ומיועדת לשימוש אישי בלבד, ללא העברה, הפצה או שימוש מסחרי. אני מסכים/ה לתנאי השימוש ולמדיניות הפרטיות.'
