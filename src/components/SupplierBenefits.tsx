import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'

interface Benefit { id: string; supplier: string; text: string; code: string; image: string; url: string }

/** Supplier benefits the studio published. "בקרוב" until there is at least one. */
export function SupplierBenefits({ url }: { url: string }) {
  const [benefits, setBenefits] = useState<Benefit[] | null>(null)
  useEffect(() => {
    let active = true
    apiFetch<{ benefits: Benefit[] }>('/api/rooms/benefits').then((r) => active && setBenefits(r.benefits ?? []), () => active && setBenefits([]))
    return () => {
      active = false
    }
  }, [])
  if (!benefits) return <p className="soon" aria-hidden>&nbsp;</p>
  if (!benefits.length)
    return url ? (
      <a className="outline-btn" href={url} target="_blank" rel="noopener noreferrer">להטבות הספקים ←</a>
    ) : (
      <p className="soon" data-benefits-soon>בקרוב</p>
    )
  return (
    <ul className="benefit-list" data-benefits>
      {benefits.map((b) => (
        <li key={b.id}>
          {b.image && <img src={b.image} alt="" loading="lazy" />}
          <h3>{b.supplier}</h3>
          {b.text && <p>{b.text}</p>}
          {b.code && <p>קוד הטבה: <bdi>{b.code}</bdi></p>}
          {b.url && <a className="link" href={b.url} target="_blank" rel="noopener noreferrer">לאתר הספק ←</a>}
        </li>
      ))}
    </ul>
  )
}
