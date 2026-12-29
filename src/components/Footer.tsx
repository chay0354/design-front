import { Link } from 'react-router-dom'
import { Facebook, Instagram } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { hasStoredSession } from '../utils/session'
import { useSiteTexts } from '../data/siteTexts'
import { BRAND } from './brand'

export interface FooterLink {
  label: string
  /** A site page ("/about") or a full address ("https://…", "mailto:…", "tel:…"). */
  url: string
}

export interface FooterConfig {
  links: FooterLink[]
  email: string
  phone: string
  copyright: string
  instagram: string
  facebook: string
  tiktok: string
}

export const DEFAULT_FOOTER: FooterConfig = {
  links: [
    { label: 'אודות הסטודיו', url: '/about' },
    { label: 'לפני שרוכשים', url: '/faq' },
    { label: 'שובר מתנה', url: '/gift' },
  ],
  email: 'studio@petite-dreams.com',
  phone: '',
  copyright: '© Petite Dreams',
  instagram: '',
  facebook: '',
  tiktok: '',
}

/** The footer as the admin set it (admin › טקסטים באתר › כותרת תחתונה), over the defaults. */
export function readFooterConfig(saved: Record<string, string>): FooterConfig {
  let stored: Partial<FooterConfig> = {}
  try {
    stored = saved['footer.config'] ? (JSON.parse(saved['footer.config']) as Partial<FooterConfig>) : {}
  } catch {
    stored = {}
  }
  return {
    ...DEFAULT_FOOTER,
    // Social links saved before the footer form existed.
    instagram: saved['social.instagram'] || '',
    facebook: saved['social.facebook'] || '',
    ...stored,
    links: Array.isArray(stored.links) ? stored.links.filter((l) => l && l.label && l.url) : DEFAULT_FOOTER.links,
  }
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
      <path d="M14 3c.4 2.6 2.3 4.4 5 4.6" />
    </svg>
  )
}

const validUrl = (href: string) => /^https?:\/\/\S+$/.test(href.trim())

/** Instagram and Facebook always show (linked once the admin enters the address); TikTok only with a link. */
function SocialLinks({ config }: { config: FooterConfig }) {
  const links = [
    { href: config.instagram, label: 'אינסטגרם', Icon: Instagram, always: true },
    { href: config.facebook, label: 'פייסבוק', Icon: Facebook, always: true },
    { href: config.tiktok, label: 'טיקטוק', Icon: TikTokIcon, always: false },
  ].filter((l) => l.always || (l.href && validUrl(l.href)))
  return (
    <div className="mt-8 flex items-center justify-center gap-6" data-social-icons>
      {links.map(({ href, label, Icon }, i) => (
        <span key={label} className="flex items-center gap-6">
          {i > 0 && <span className="h-7 w-px bg-[#CFC6BA]" aria-hidden="true" />}
          {href && validUrl(href) ? (
            <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="text-[#8B6A3E] hover:opacity-80">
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

function FooterAnchor({ link }: { link: FooterLink }) {
  if (link.url.startsWith('/')) {
    return (
      <Link to={link.url} className="hover:underline">
        {link.label}
      </Link>
    )
  }
  const external = /^https?:/.test(link.url)
  return (
    <a href={link.url} className="hover:underline" {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
      {link.label}
    </a>
  )
}

/** The site footer (same on every page): logo, links, contact, social icons. */
export function Footer() {
  const { user, loading } = useAuth()
  const pending = loading && !user && hasStoredSession()
  const { saved } = useSiteTexts()
  const config = readFooterConfig(saved)
  return (
    <footer className="bg-[#ECE8E2] px-5 pt-10 pb-10 text-center">
      <img src="/assets/logo-designed-to-grow.png" alt="Petite dreams — Designed to Grow" className="mx-auto h-auto w-56" />
      <nav aria-label="קישורים" className="mt-8 flex flex-col items-center gap-4 text-[15px]" style={{ color: BRAND.ink }}>
        {config.links.map((l) => (
          <FooterAnchor key={l.label + l.url} link={l} />
        ))}
        {user ? (
          <Link to="/account" className="hover:underline">
            האזור האישי
          </Link>
        ) : (
          <Link style={pending ? { visibility: 'hidden' } : undefined} to="/login" className="hover:underline">
            התחברות לאזור האישי
          </Link>
        )}
        {config.email && (
          <a href={`mailto:${config.email}`} className="hover:underline">
            יצירת קשר
          </a>
        )}
        {config.phone && (
          <a href={`tel:${config.phone.replace(/[^\d+]/g, '')}`} className="hover:underline" dir="ltr">
            {config.phone}
          </a>
        )}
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
      <SocialLinks config={config} />
      {config.copyright && <p className="mt-8 text-[11px] tracking-[0.2em] text-[#7E7469]">{config.copyright}</p>}
    </footer>
  )
}
