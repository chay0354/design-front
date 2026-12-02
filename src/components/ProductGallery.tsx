import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { ProductImage } from './ProductImage'

/** The product's thumbnail; when it has more images, a tap opens them all in order. */
export function ProductGallery({ images, alt, className }: { images: string[]; alt: string; className?: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const list = images.filter(Boolean)
  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : (i + 1) % list.length))
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? i : (i - 1 + list.length) % list.length))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, list.length])

  if (list.length < 2) return <ProductImage src={list[0] ?? ''} alt={alt} className={className} />
  return (
    <>
      <button type="button" className="relative shrink-0" onClick={() => setOpen(0)} aria-label={`${list.length} תמונות: ${alt}`}>
        <ProductImage src={list[0]} alt={alt} className={className} />
        <span className="absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[10px] text-white">{list.length}</span>
      </button>
      {open !== null && (
        <div role="dialog" aria-label={alt} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setOpen(null)}>
          <div className="relative w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="סגירה" className="absolute -top-10 left-0 text-white" onClick={() => setOpen(null)}>
              <X className="h-6 w-6" />
            </button>
            <img src={list[open]} alt={alt} referrerPolicy="no-referrer" className="max-h-[70vh] w-full rounded-lg bg-white object-contain" />
            <div className="mt-3 flex items-center justify-between text-white">
              <button type="button" aria-label="הקודמת" onClick={() => setOpen((open - 1 + list.length) % list.length)}>
                <ChevronRight className="h-6 w-6" />
              </button>
              <span className="text-sm">
                {open + 1} / {list.length}
              </span>
              <button type="button" aria-label="הבאה" onClick={() => setOpen((open + 1) % list.length)}>
                <ChevronLeft className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
