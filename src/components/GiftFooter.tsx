import { Link } from 'react-router-dom'
import '../styles/voucher.css'

/** The one footer of the whole gift journey: the logo with a line of links, the same on every gift page. */
export function GiftFooter() {
  return (
    <footer className="pd-gift-footer print:hidden">
      <img src="/assets/logo-designed-to-grow.png" alt="Petite Dreams – Designed to Grow" />
      <p>
        <Link to="/about">אודות הסטודיו</Link> · <Link to="/faq">לפני שרוכשים</Link> · <Link to="/account">האזור האישי</Link>
      </p>
    </footer>
  )
}
