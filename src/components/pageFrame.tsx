import { Link } from 'react-router-dom'

/** The star and two hairlines at the exact About V6 sizes (64px lines, 14px star). */
export function StarDivider() {
  return (
    <div className="my-[19px] flex items-center justify-center gap-2.5" aria-hidden="true">
      <span className="h-px w-16 bg-[#A9AA99]" />
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="#866B44">
        <path d="M10 0Q11 8 20 10Q11 12 10 20Q9 12 0 10Q9 8 10 0" />
      </svg>
      <span className="h-px w-16 bg-[#A9AA99]" />
    </div>
  )
}

/** The short footer approved with About V6: small logo and a few links. */
export function ShortFooter({ links }: { links: { to: string; label: string }[] }) {
  return (
    <footer className="mx-auto max-w-[560px] bg-[#F8F6F2] px-5 pt-[31px] pb-6 text-center">
      <img src="/assets/logo-designed-to-grow.png" alt="Petite dreams — Designed to Grow" className="mx-auto h-auto w-[120px]" />
      <nav aria-label="קישורים" className="mt-[25px] flex justify-center gap-4 text-[13px] text-[#7A5F44] underline">
        {links.map((x) => <Link key={x.to} to={x.to}>{x.label}</Link>)}
      </nav>
    </footer>
  )
}
