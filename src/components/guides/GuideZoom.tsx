import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

const MIN = 1
const MAX = 4

/** Full-screen view of one guide picture or wall layout: zoom, pan, and a return to the same place on the page. */
export function GuideZoom({
  label,
  children,
  onClose,
}: {
  label: string
  children: ReactNode
  onClose: () => void
}) {
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; scale: number } | null>(null)
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)
  const scrollY = useRef(window.scrollY)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
      window.scrollTo(0, scrollY.current)
    }
  }, [onClose])

  const clamp = (value: number) => Math.min(MAX, Math.max(MIN, value))
  const zoomBy = (delta: number) => {
    setScale((current) => {
      const next = clamp(Math.round((current + delta) * 10) / 10)
      if (next === 1) setPan({ x: 0, y: 0 })
      return next
    })
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* Capture is optional; pan still follows the pointer while it stays on the stage. */
    }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale }
      drag.current = null
    } else if (scale > 1) {
      drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch.current.distance > 0) {
        const next = clamp(pinch.current.scale * (distance / pinch.current.distance))
        setScale(next)
        if (next === 1) setPan({ x: 0, y: 0 })
      }
      return
    }
    if (drag.current && scale > 1) {
      setPan({
        x: drag.current.panX + (event.clientX - drag.current.x),
        y: drag.current.panY + (event.clientY - drag.current.y),
      })
    }
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) drag.current = null
  }

  return (
    <div className="guide-zoom" role="dialog" aria-modal="true" aria-label={label} data-guide-zoom>
      <div className="guide-zoom-bar">
        <button type="button" onClick={() => zoomBy(-0.5)} aria-label="הקטנה" disabled={scale <= MIN}>
          −
        </button>
        <button type="button" onClick={() => zoomBy(0.5)} aria-label="הגדלה" disabled={scale >= MAX}>
          +
        </button>
        <button type="button" className="guide-zoom-close" onClick={onClose} aria-label="סגירה">
          ×
        </button>
      </div>
      <div
        className="guide-zoom-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="guide-zoom-asset" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}>
          {children}
        </div>
      </div>
    </div>
  )
}

/** A picture or layout that opens enlarged. The magnifier sits on the corner and does not cover the drawing. */
export function Zoomable({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <figure className="guide-zoomable">
      <button type="button" className="guide-zoom-open" aria-label={`הגדלת ${label}`} onClick={() => setOpen(true)}>
        {children}
        <span className="guide-zoom-icon" aria-hidden="true">
          +
        </span>
      </button>
      {open && (
        <GuideZoom label={label} onClose={() => setOpen(false)}>
          {children}
        </GuideZoom>
      )}
    </figure>
  )
}
