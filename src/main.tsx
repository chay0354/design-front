import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
const studio = /^\/studio\/?$/.test(window.location.pathname)
const App = lazy(() => studio ? import('./studio/StudioRoot') : import('./App.tsx'))
import './index.css'
import { loadSiteTexts } from './data/siteTexts'
import { reportClientError } from './utils/tracking'
import { watchAppVersion } from './utils/appVersion'

watchAppVersion()

// Replaced images and texts load first and on their own; refreshed when the visitor returns to the tab.
if (!studio) void loadSiteTexts()
document.addEventListener('visibilitychange', () => {
  if (!studio && document.visibilityState === 'visible') void loadSiteTexts()
})

// An image that fails to load (an old or blocked address) shows a neat placeholder instead of a broken icon.
const IMAGE_FALLBACK = '/assets/packages/item-decor.svg'
document.addEventListener(
  'error',
  (event) => {
    const img = event.target
    if (!(img instanceof HTMLImageElement) || img.dataset.fallback || img.src.endsWith(IMAGE_FALLBACK)) return
    img.dataset.fallback = '1'
    img.title = img.title || 'התמונה לא נטענה — אפשר להחליף אותה'
    img.src = IMAGE_FALLBACK
  },
  true,
)

// Errors outside a page render (event handlers, timers) are reported too.
window.addEventListener('error', (event) => {
  if (event.error) reportClientError(event.error, { stepKind: 'window' })
})
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason
  if (reason instanceof Error && !/fetch|network|load failed/i.test(reason.message)) reportClientError(reason, { stepKind: 'promise' })
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}><App /></Suspense>
  </StrictMode>,
)
