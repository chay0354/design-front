import { getPendingTexts } from '../data/siteTexts'

/**
 * A tab that stays open keeps running the code it first loaded. After a release it would show the
 * old pages until a manual refresh, so the site checks /version.json and, when a newer version is
 * out, reloads on the next page change or when the visitor comes back to the tab.
 * Questionnaire answers are kept in the tab, so a reload never loses them.
 */
let stale = false
let lastCheck = 0

async function check() {
  if (__BUILD_ID__ === 'dev' || stale) return stale
  if (Date.now() - lastCheck < 30_000) return stale
  lastCheck = Date.now()
  try {
    const res = await fetch('/version.json', { cache: 'no-store' })
    if (!res.ok) return stale
    const { id } = (await res.json()) as { id?: string }
    if (id && id !== __BUILD_ID__) stale = true
  } catch {
    // offline: try again later
  }
  return stale
}

/** The old version is never drawn on the way to the new one. */
function reload() {
  document.documentElement.style.visibility = 'hidden'
  window.location.reload()
}

const safeToReload = () => Object.keys(getPendingTexts()).length === 0

/** Called on every page change: loads the new version of the page being opened. */
export function onRouteChange() {
  if (stale && safeToReload()) {
    reload()
    return
  }
  void check()
}

export function watchAppVersion() {
  if (__BUILD_ID__ === 'dev') return
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    void check().then((isStale) => {
      if (isStale && safeToReload()) reload()
    })
  })
  window.setInterval(() => void check(), 10 * 60_000)
}
