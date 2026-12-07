import { useRef, useState } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { setPendingText, useSiteTexts } from '../data/siteTexts'

/**
 * An image on a general site page that the admin can replace (admin › טקסטים באתר, edit mode).
 * The chosen image is uploaded and saved with the page texts.
 */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

export function EditableImage({ k, src, alt, className }: { k: string; src: string; alt: string; className?: string }) {
  const { text, editing, ready } = useSiteTexts()
  const { uploadImage } = useData()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const current = text(k, src)
  // Until the saved images are known (first visit on this device), keep the space empty instead of
  // flashing the built-in image that the admin may have replaced.
  const img = ready ? (
    <img src={current} alt={alt} loading="lazy" className={className} data-site-image={editing ? undefined : k} />
  ) : (
    <img src={BLANK} alt={alt} className={`${className ?? ''} bg-[#EFEBE5]`} data-image-pending />
  )
  if (!editing) return img
  return (
    <span className="relative block" data-site-image={k}>
      {img}
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs text-[#4A4A4A] shadow"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} החלפת תמונה
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          setBusy(true)
          try {
            setPendingText(k, await uploadImage(file), src)
          } catch {
            alert('העלאת התמונה נכשלה')
          } finally {
            setBusy(false)
          }
        }}
      />
    </span>
  )
}
