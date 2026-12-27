import { useEffect, useState } from 'react'
import { fetchPrivateImage } from '../../utils/backend'
import '../../styles/main-wall.css'

export type MainWallGuideData = {
  eyebrow: string
  title: string
  subtitle: string
  sections: {
    id: string
    eyebrow?: string
    title: string
    image?: string
    body?: string[]
    note?: string
    plans?: { n: string; image: string; title: string; text: string }[]
    treatments?: { code: string; n: string; title: string; text: string }[]
    compositions?: { image: string; title: string; size: string }[]
  }[]
}

/** A guide picture from the server (entitlement checked per request), never a public path. */
function PrivateImage({ name, alt, className }: { name: string; alt: string; className?: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    let active = true
    fetchPrivateImage(`/api/rooms/guide-asset/main-wall/${name}.webp`).then((u) => {
      url = u
      if (active) setSrc(u)
    })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [name])
  return src ? (
    <img src={src} alt={alt} className={className} draggable={false} onContextMenu={(e) => e.preventDefault()} />
  ) : (
    <div className={`mw-img-wait ${className || ''}`} aria-hidden />
  )
}

/** THE MAIN WALL — the approved general guide as live, responsive RTL text (no download, print or share). */
export function MainWallGuide({ guide }: { guide: MainWallGuideData }) {
  return (
    <article className="mw-guide" data-main-wall-guide>
      <header className="mw-cover">
        <div className="mw-eyebrow">{guide.eyebrow}</div>
        <h1>{guide.title}</h1>
        <p>{guide.subtitle}</p>
      </header>
      {guide.sections.map((section) => (
        <section key={section.id} className={`mw-section mw-${section.id}`} aria-labelledby={`mw-${section.id}-title`}>
          {section.eyebrow && <div className="mw-eyebrow dark">{section.eyebrow}</div>}
          <h2 id={`mw-${section.id}-title`}>{section.title}</h2>
          {section.image && <PrivateImage name={section.image} alt={section.title} className="mw-hero" />}
          {section.body?.map((p) => <p key={p}>{p}</p>)}
          {section.plans && (
            <ol className="mw-plans">
              {section.plans.map((plan) => (
                <li key={plan.n}>
                  <PrivateImage name={plan.image} alt={`תוכנית ${plan.n}: ${plan.title}`} />
                  <div>
                    <span className="mw-n">{plan.n}</span>
                    <h3>{plan.title}</h3>
                    <p>{plan.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {section.treatments && (
            <ol className="mw-treatments">
              {section.treatments.map((t) => (
                <li key={t.code} data-treatment={t.code}>
                  <PrivateImage name={t.code} alt={t.title} />
                  <div>
                    <span className="mw-n">{t.n}</span>
                    <h3>{t.title}</h3>
                    <p>{t.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {section.compositions && (
            <ul className="mw-compositions">
              {section.compositions.map((c) => (
                <li key={c.image}>
                  <PrivateImage name={c.image} alt={c.title} />
                  <h3>{c.title}</h3>
                  <small dir="ltr">{c.size}</small>
                </li>
              ))}
            </ul>
          )}
          {section.note && <p className="mw-note">{section.note}</p>}
        </section>
      ))}
    </article>
  )
}
