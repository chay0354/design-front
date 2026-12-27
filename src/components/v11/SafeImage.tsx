import { useEffect, useState } from 'react'

/**
 * QA-07: an image that never leaves an empty hole. The box keeps its size (aspect-ratio, stone background) while the
 * file loads; a broken or slow file falls back to the next source, then to the collection name, never to a blank area.
 */
export function SafeImage({
  sources,
  alt,
  className = '',
  fallback,
  fetchPriority,
}: {
  sources: string[]
  alt: string
  className?: string
  fallback?: React.ReactNode
  fetchPriority?: 'high' | 'low' | 'auto'
}) {
  const list = sources.filter(Boolean)
  const key = list.join('|')
  const [index, setIndex] = useState(0)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    setIndex(0)
    setLoaded(false)
  }, [key])
  const src = list[index]
  if (!src) return <>{fallback ?? null}</>
  return (
    <img
      key={src}
      alt={alt}
      className={`${className} safe-image${loaded ? ' is-loaded' : ''}`}
      data-safe-image={loaded ? 'loaded' : 'loading'}
      fetchPriority={fetchPriority}
      src={src}
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false)
        setIndex((i) => i + 1)
      }}
    />
  )
}
