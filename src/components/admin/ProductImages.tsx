import { useState } from 'react'
import { ChevronLeft, ChevronRight, Images, Loader2, Star, Upload, X } from 'lucide-react'
import type { ThemeShoppingItem } from '../../data/themePackages'
import { apiFetch } from '../../utils/backend'

/** All of a product's images in display order: the main image first. */
export function productImages(item: Pick<ThemeShoppingItem, 'image' | 'images'>): string[] {
  return [...new Set([item.image, ...(item.images ?? [])].filter((src): src is string => Boolean(src)))]
}

/** Writes an ordered image list back: the first one is the main image. */
export function withImages<T extends ThemeShoppingItem>(item: T, list: string[]): T {
  const [main = '', ...rest] = [...new Set(list.filter(Boolean))]
  const next = { ...item, image: main }
  if (rest.length) next.images = rest
  else delete next.images
  return next
}

/** Admin: several images per product — add, reorder, choose the main one, remove. */
export function ProductImages<T extends ThemeShoppingItem>({
  item,
  onChange,
  onUpload,
}: {
  item: T
  onChange: (item: T) => void
  onUpload: (file: File) => Promise<string>
}) {
  const list = productImages(item)
  const [busy, setBusy] = useState(false)
  const [gallery, setGallery] = useState<string[] | null>(null)
  const set = (next: string[]) => onChange(withImages(item, next))
  const move = (index: number, by: number) => {
    const next = [...list]
    const target = index + by
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    set(next)
  }
  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const urls: string[] = []
      for (const file of [...files]) urls.push(await onUpload(file))
      set([...list, ...urls])
    } catch {
      alert('העלאת התמונה נכשלה')
    } finally {
      setBusy(false)
    }
  }
  const openGallery = async () => {
    setBusy(true)
    try {
      const { images } = await apiFetch<{ images: string[] }>(`/api/admin/products/gallery?url=${encodeURIComponent(item.link)}`)
      setGallery(Array.isArray(images) ? images : [])
    } catch {
      setGallery([])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2" data-product-images>
      <div className="flex flex-wrap items-center gap-2">
        {list.map((src, index) => (
          <div key={src} className={`relative h-16 w-16 overflow-hidden rounded-sm border bg-white ${index === 0 ? 'border-[#8B7340] ring-1 ring-[#8B7340]' : 'border-[#E8DED2]'}`}>
            <img referrerPolicy="no-referrer" src={src} alt="" className="h-full w-full object-cover" />
            {index === 0 && <span className="absolute right-0 top-0 bg-[#8B7340] px-1 text-[9px] text-white">ראשית</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-white/85 px-0.5 text-[#4A4A4A]">
              <button type="button" aria-label="הזזה ימינה" onClick={() => move(index, -1)} disabled={index === 0} className="disabled:opacity-30">
                <ChevronRight className="h-3 w-3" />
              </button>
              {index > 0 && (
                <button type="button" aria-label="תמונה ראשית" title="תמונה ראשית" onClick={() => set([src, ...list.filter((s) => s !== src)])}>
                  <Star className="h-3 w-3" />
                </button>
              )}
              <button type="button" aria-label="הסרת תמונה" onClick={() => set(list.filter((s) => s !== src))}>
                <X className="h-3 w-3" />
              </button>
              <button type="button" aria-label="הזזה שמאלה" onClick={() => move(index, 1)} disabled={index === list.length - 1} className="disabled:opacity-30">
                <ChevronLeft className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
        <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-sm border border-dashed border-[#D9CBB8] text-[10px] text-[#8B7340]" title="הוספת תמונות">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          הוספה
          <input type="file" accept="image/*" multiple className="hidden" aria-label="הוספת תמונות למוצר" onChange={(e) => void upload(e.target.files)} />
        </label>
        {/^https?:\/\//.test(item.link) && (
          <button type="button" onClick={() => void openGallery()} className="flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-sm border border-dashed border-[#D9CBB8] text-[10px] text-[#8B7340]">
            <Images className="h-4 w-4" />
            מהגלריה
          </button>
        )}
      </div>
      {gallery && (
        <div className="rounded-sm border border-[#EFE8DF] bg-[#FBF8F4] p-2">
          <div className="mb-1 flex items-center justify-between text-[11px] text-[#6B6B6B]">
            <span>{gallery.length ? 'לחצו על תמונה כדי להוסיף אותה' : 'לא נמצאו תמונות בדף המוצר'}</span>
            <button type="button" onClick={() => setGallery(null)} aria-label="סגירת הגלריה">
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {gallery.map((src) => (
              <button key={src} type="button" disabled={list.includes(src)} onClick={() => set([...list, src])} className="h-14 w-14 overflow-hidden rounded-sm border border-[#E8DED2] disabled:opacity-40">
                <img referrerPolicy="no-referrer" src={src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="text-[10px] text-[#7E7469]">התמונה הראשונה היא הראשית. החצים משנים את הסדר.</p>
    </div>
  )
}
