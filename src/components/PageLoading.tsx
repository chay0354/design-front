import { useEffect, useState } from 'react'

/** When the last loading screen left. One that follows it at once (account, then catalogue) continues it, with no jump. */
let lastSeen = -Infinity

export function PageLoading() {
  // A short load ends before anything is drawn: the spinner fades in only when there is really something to wait for.
  const [style] = useState(() => ({ fresh: performance.now() - lastSeen > 500, spin: { animationDelay: `-${Math.round(performance.now() % 1000)}ms` } }))
  useEffect(
    () => () => {
      lastSeen = performance.now()
    },
    [],
  )
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FDFCFB]" data-page-loading>
      <div className={`text-center ${style.fresh ? 'pd-loading-in' : ''}`}>
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#E8DED2] border-t-[#C8B6A6]" style={style.spin} />
        <p className="text-[#6B6B6B]">טוען...</p>
      </div>
    </div>
  )
}
