import { useRef, useState } from 'react'
import { Camera, Check, Download, Loader2, RefreshCw, Shuffle } from 'lucide-react'
import { apiFetch } from '../utils/backend'
import { compressPhoto } from './RoomVisualizer'

export type MixProduct = { name: string; image: string }

const MAX_PRODUCTS = 5

type Props = {
  packageId: string
  products: MixProduct[]
  cardClassName: string
}

/**
 * Mix & match: the family uploads the original photo of the room, picks products from the
 * shopping list, and the AI dresses exactly those products onto their own room.
 */
export function MixAndMatch({ packageId, products, cardClassName }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [result, setResult] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (products.length === 0) return null

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    try {
      setPhoto(await compressPhoto(file))
      setResult(null)
    } catch {
      setError('לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת (JPG או PNG).')
    }
  }

  const toggle = (image: string) => {
    setError('')
    setSelected((prev) => {
      if (prev.includes(image)) return prev.filter((i) => i !== image)
      if (prev.length >= MAX_PRODUCTS) {
        setError(`אפשר לבחור עד ${MAX_PRODUCTS} מוצרים בכל פעם`)
        return prev
      }
      return [...prev, image]
    })
  }

  const dress = async () => {
    if (!photo || selected.length === 0 || busy) return
    setBusy(true)
    setError('')
    try {
      const chosen = products.filter((p) => selected.includes(p.image))
      const data = await apiFetch<{ imageUrl: string }>('/api/rooms/mix-match', {
        body: { packageId, image: photo, products: chosen.map((p) => ({ imageUrl: p.image, name: p.name })) },
      })
      setResult(data.imageUrl)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(message && !/load failed|failed to fetch|networkerror/i.test(message) ? message : 'לא הצלחנו להלביש את המוצרים, נסו שוב')
    } finally {
      setBusy(false)
    }
  }

  const shown = result || photo

  return (
    <section data-mix-match className={`relative overflow-hidden ${cardClassName.replace('bg-white', '')} bg-[#FCF8F4] px-4 py-5 sm:px-6`}>
      <div className="text-center">
        <h2 className="flex items-center justify-center gap-2 text-xl font-semibold text-[#3B302A]" dir="ltr">
          Mix &amp; Match
          <Shuffle className="h-5 w-5 text-[#A27A5C]" strokeWidth={1.5} />
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-6 text-[#5F554C]">
          מעלים תמונה של החדר כמו שהוא היום, בוחרים מוצרים מהרשימה, וה-AI מלביש אותם על החדר שלכם.
        </p>
      </div>

      <div className="relative mx-auto mt-4 w-full max-w-lg overflow-hidden rounded-2xl border-[1.5px] border-dashed border-[#C9B4A1] bg-white">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          disabled={busy}
          data-mix-photo
          className={`absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 ${photo ? 'pointer-events-none' : ''}`}
          onChange={(e) => {
            void onFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {shown ? (
          <img
            src={shown}
            alt={result ? 'החדר שלכם עם המוצרים שבחרתם' : 'תמונת החדר שהעליתם'}
            data-mix-image
            className="max-h-[70vh] w-full object-contain"
          />
        ) : (
          <span className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
            <Camera className="h-8 w-8 text-[#5F4B3B]" strokeWidth={1.2} />
            <span className="text-[14px] text-[#3B302A]">העלאת תמונת החדר המקורי</span>
            <span className="text-[11px] text-[#7A7068]">מפתח החדר, בזווית רחבה</span>
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-white/75 px-4 text-center text-[13px] text-[#3B302A]">
            <Loader2 className="h-7 w-7 animate-spin text-[#9C7458]" />
            מלבישים את המוצרים על החדר שלכם…
            <span className="text-[11px] text-[#7A7068]">זה יכול לקחת עד דקה</span>
          </span>
        )}
      </div>

      {photo && (
        <div className="mt-2 flex flex-wrap justify-center gap-3 text-[12px]">
          {result && (
            <button type="button" onClick={() => setResult(null)} className="text-[#7A6150] underline">
              חזרה לתמונה המקורית
            </button>
          )}
          <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="inline-flex items-center gap-1 text-[#7A6150] underline">
            <RefreshCw className="h-3 w-3" /> החלפת תמונת החדר
          </button>
          {result && (
            <a
              href={`${result}${result.includes('?') ? '&' : '?'}download=petite-dreams-mix.png`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#7A6150] underline"
            >
              <Download className="h-3 w-3" /> שמירת התמונה
            </a>
          )}
        </div>
      )}

      <p className="mt-4 mb-2 text-center text-[13px] font-medium text-[#3B302A]">
        בחרו מוצרים להלבשה <span className="font-normal text-[#7A7068]">(עד {MAX_PRODUCTS})</span>
      </p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" data-mix-products>
        {products.map((product) => {
          const active = selected.includes(product.image)
          return (
            <button
              key={product.image}
              type="button"
              title={product.name}
              aria-label={product.name}
              aria-pressed={active}
              disabled={busy}
              onClick={() => toggle(product.image)}
              className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-white ${
                active ? 'border-[#9C7458]' : 'border-[#EFE3D7] hover:border-[#C9B4A1]'
              }`}
            >
              <img src={product.image} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
              {active && (
                <span className="absolute top-1 left-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#9C7458] text-white">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              )}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={photo ? dress : () => inputRef.current?.click()}
        disabled={busy || (Boolean(photo) && selected.length === 0)}
        className="mx-auto mt-4 flex w-full max-w-sm items-center justify-center gap-2 rounded-full bg-[#9C7458] py-2.5 text-[14px] text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : photo ? <Shuffle className="h-4 w-4" strokeWidth={1.6} /> : <Camera className="h-4 w-4" strokeWidth={1.6} />}
        {busy
          ? 'מלבישים…'
          : !photo
            ? 'העלאת תמונת החדר'
            : selected.length === 0
              ? 'בחרו מוצרים'
              : `הלבישו ${selected.length === 1 ? 'מוצר אחד' : `${selected.length} מוצרים`} על החדר`}
      </button>

      {error && <p className="mt-3 text-center text-[13px] text-[#B4532A]">{error}</p>}

      <p className="mt-3 text-center text-[11px] leading-5 text-[#7A7068]">
        התמונה נוצרת באמצעות בינה מלאכותית להמחשה בלבד, ואינה מבטיחה התאמה מדויקת למידות החדר.
      </p>
    </section>
  )
}
