import { Link } from 'react-router-dom'
import { Facebook, Instagram } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSiteTexts } from '../data/siteTexts'
import { BRAND } from './brand'

const LINKS: { to: string; label: string }[] = [
  { to: '/about', label: 'אודות הסטודיו' },
  { to: '/faq', label: 'לפני שרוכשים' },
  { to: '/gift', label: 'שובר מתנה' },
]

/**
 * Instagram / Facebook icons. Until the admin enters the studio's addresses (admin › טקסטים באתר),
 * they show without a link.
 */
function SocialLinks() {
  const { saved } = useSiteTexts()
  const links = [
    { href: saved['social.instagram'], label: 'אינסטגרם', Icon: Instagram },
    { href: saved['social.facebook'], label: 'פייסבוק', Icon: Facebook },
  ]
  return (
    <div className="mt-8 flex items-center justify-center gap-6" data-social-icons>
      {links.map(({ href, label, Icon }, i) => (
        <span key={label} className="flex items-center gap-6">
          {i > 0 && <span className="h-7 w-px bg-[#CFC6BA]" aria-hidden="true" />}
          {href && /^https?:\/\//.test(href) ? (
            <a href={href} target="_blank" rel="noreferrer" aria-label={label} className="text-[#8B6A3E] hover:opacity-80">
              <Icon className="h-7 w-7" strokeWidth={1.6} />
            </a>
          ) : (
            <span role="img" aria-label={label} className="text-[#8B6A3E]">
              <Icon className="h-7 w-7" strokeWidth={1.6} />
            </span>
          )}
        </span>
      ))}
    </div>
  )
}

/** The site footer (same on every page): logo, links, social icons. */
export function Footer() {
  const { user } = useAuth()
  return (
    <footer className="bg-[#ECE8E2] px-5 pt-10 pb-10 text-center">
      <img src="/assets/logo-full.png" alt="Petite dreams — Great design for little ones" className="mx-auto h-auto w-56" />
      <nav aria-label="קישורים" className="mt-8 flex flex-col items-center gap-4 text-[15px]" style={{ color: BRAND.ink }}>
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className="hover:underline">
            {l.label}
          </Link>
        ))}
        {user ? (
          <Link to="/account" className="hover:underline">
            האזור האישי
          </Link>
        ) : (
          <Link to="/login" className="hover:underline">
            התחברות לאזור האישי
          </Link>
        )}
        <a href="mailto:studio@petite-dreams.com" className="hover:underline">
          יצירת קשר
        </a>
        <span className="flex gap-2">
          <Link to="/terms" className="hover:underline">
            תקנון
          </Link>
          ·
          <Link to="/privacy" className="hover:underline">
            פרטיות
          </Link>
        </span>
      </nav>
      <SocialLinks />
      <p className="mt-8 text-[11px] tracking-[0.2em] text-[#7E7469]">© Petite Dreams</p>
    </footer>
  )
}
