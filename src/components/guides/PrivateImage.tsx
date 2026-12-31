import { useEffect, useState } from 'react'
import { fetchPrivateImage } from '../../utils/backend'
import { Zoomable } from './GuideZoom'

/** A guide picture from the server (entitlement checked per request), never a public path. */
export function PrivateImage({ guide, name, alt, className }: { guide: string; name: string; alt: string; className?: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    let active = true
    void fetchPrivateImage(`/api/rooms/guide-asset/${guide}/${name}.webp`).then((u) => {
      if (active) { url = u; setSrc(u) } else if (u) URL.revokeObjectURL(u)
    }).catch(() => {})
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [guide, name])
  if (!src) return <div className={`mw-img-wait ${className || ''}`} aria-hidden />
  return (
    <Zoomable label={alt}>
      <img src={src} alt={alt} className={className} draggable={false} onContextMenu={(e) => e.preventDefault()} />
    </Zoomable>
  )
}
