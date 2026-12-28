import { Link } from 'react-router-dom'
import '../styles/voucher.css'

/** The approved footer of the gift journey (V6): a small logo with one line of links; on the voucher itself, the logo alone. */
export function GiftFooter({ logoOnly = false }: { logoOnly?: boolean }) {
  return (
    <footer className={`pd-gift-footer print:hidden ${logoOnly ? 'is-logo' : ''}`}>
      <img src="/assets/logo-designed-to-grow.png" alt="Petite Dreams – Designed to Grow" />
      {!logoOnly && (
        <p>
          <Link to="/about">אודות הסטודיו</Link> · <Link to="/faq">לפני שרוכשים</Link> · <Link to="/account">האזור האישי</Link>
        </p>
      )}
    </footer>
  )
}
