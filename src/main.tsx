import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { loadSiteTexts } from './data/siteTexts'

// Replaced images and texts load first and on their own; refreshed when the visitor returns to the tab.
void loadSiteTexts()
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void loadSiteTexts()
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
