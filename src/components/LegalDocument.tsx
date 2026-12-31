import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { useSiteTexts } from '../data/siteTexts'
import { EditableText } from './EditableText'
import { Footer } from './Footer'
import { Header } from './Header'
import { StarDivider } from './pageFrame'

export interface LegalSection {
  title: string
  titleKey?: string
  body: ReactNode
}

interface Props {
  kind: 'terms' | 'privacy'
  title: ReactNode
  sections: LegalSection[]
  children: ReactNode
}

export function LegalDocument({ kind, title, sections, children }: Props) {
  const { text, ready } = useSiteTexts()
  const { hash, search, key } = useLocation()
  const contents = useRef<HTMLDetailsElement>(null)
  const id = (index: number) => `${kind}-${index + 1}`
  const number = (index: number) => kind === 'terms' ? `${index + 1}. ` : ''

  // Privacy headings already include their numbers in the editable source.
  // Reposition after site text loading, including direct links and Back/Forward.
  useEffect(() => {
    if (!hash.startsWith('#' + kind + '-')) return
    const heading = document.getElementById(hash.slice(1))
    if (!heading) return
    if (contents.current) contents.current.open = false
    const frame = requestAnimationFrame(() => {
      heading.focus({ preventScroll: true })
      heading.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [kind, hash, key, ready])

  return (
    <div className="min-h-screen bg-[#F7F5F1]">
      <Header />
      <main dir="rtl" data-legal={kind} className="mx-auto max-w-3xl px-6 pt-6 pb-12 text-right text-base leading-[1.75] text-[#4A4540] [overflow-wrap:anywhere] sm:px-8">
        <header className="text-center">
          <p dir="ltr" className="mb-2.5 font-serif text-xs tracking-[0.18em] text-[#745D46]">
            {kind === 'terms' ? 'TERMS OF USE' : 'PRIVACY POLICY'}
          </p>
          <h1 className="text-[28px] leading-[1.35] font-medium text-[#3C3834] sm:text-[34px]">{title}</h1>
          <StarDivider />
        </header>
        <details ref={contents} className="group border-y border-[#DED6CC] text-[#745D46]">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-2 font-bold [&::-webkit-details-marker]:hidden">
            תוכן עניינים
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
          </summary>
          <nav aria-label="תוכן עניינים" className="pb-2">
            {sections.map(({ title, titleKey }, index) => (
              <Link key={id(index)} to={{ search, hash: '#' + id(index) }}
                className="flex min-h-11 items-center py-2 underline-offset-4 hover:underline">
                {number(index)}{titleKey ? text(titleKey, title) : title}
              </Link>
            ))}
          </nav>
        </details>
        {sections.map(({ title, titleKey, body }, index) => (
          <section key={id(index)} aria-labelledby={id(index)} className="mt-9 first-of-type:mt-6">
            <h2 id={id(index)} tabIndex={-1}
              className="mb-3 scroll-mt-24 border-b border-[#C8BBAB] pb-2 text-right text-lg leading-[1.45] font-bold text-[#745D46] sm:text-xl">
              {number(index)}{titleKey ? <EditableText k={titleKey}>{title}</EditableText> : title}
            </h2>
            {body}
          </section>
        ))}
        {children}
      </main>
      <Footer />
    </div>
  )
}
