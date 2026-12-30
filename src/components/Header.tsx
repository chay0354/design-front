import { HelpHeaderButton } from './HelpChat'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Check, Gift, Grid3X3, Home, LogOut, Settings, ShoppingBag, User, WandSparkles, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { hasStoredSession } from '../utils/session'

function MenuIcon() {
  return (
    <span dir="ltr" className="inline-flex">
      <svg viewBox="0 0 28 18" className="h-[18px] w-7" aria-hidden="true">
        <path d="M4 3h20M4 9h20M4 15h20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  )
}

export function Header() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading, logout } = useAuth()
  // Signed in on this device, account still loading: keep the place, without "login" turning into the account a moment later.
  const pending = loading && !user && hasStoredSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const closeMenus = () => {
    setMenuOpen(false)
    setUserMenuOpen(false)
  }

  useEffect(() => {
    setMenuOpen(false)
    setUserMenuOpen(false)
  }, [location.pathname])

  // Escape closes an open menu.
  useEffect(() => {
    if (!menuOpen && !userMenuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeMenus()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen, userMenuOpen])

  const handleLogout = async () => {
    closeMenus()
    const wasAdmin = user?.isAdmin
    await logout()
    navigate(wasAdmin ? '/login' : '/')
  }

  if (user?.isAdmin) {
    return (
      <header className="sticky top-0 z-50 border-b border-[#E8DED2] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/admin" aria-label="PETITE DREAMS" className="min-w-0">
            <img src="/assets/logo-designed-to-grow.png" alt="" className="h-12 w-auto object-contain" />
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4">
            <a href="/studio?builder=1" className="whitespace-nowrap rounded-sm bg-[#8A6045] px-4 py-2.5 text-sm text-white hover:bg-[#75503A]">Petite Studio</a>
            <NavLink
              to="/admin"
              end
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-sm px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-[#F9F7F4] text-[#4A4A4A]'
                    : 'text-[#6B6B6B] hover:bg-[#F9F7F4]'
                }`
              }
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">לוח ניהול</span>
            </NavLink>
            <NavLink
              to="/admin/collage"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-sm px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-[#F9F7F4] text-[#4A4A4A]'
                    : 'text-[#6B6B6B] hover:bg-[#F9F7F4]'
                }`
              }
            >
              <Grid3X3 className="h-4 w-4" />
              <span className="hidden sm:inline">צור קולאז</span>
            </NavLink>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-sm px-3 py-2 text-[#6B6B6B] transition-colors hover:bg-[#F9F7F4]"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">התנתקות</span>
            </button>
          </nav>
        </div>
      </header>
    )
  }

  const intendedPackage = sessionStorage.getItem('intended_package')
  const intendedQuery = sessionStorage.getItem('intended_checkout_query')
  const cartTarget = intendedPackage
    ? `/checkout/${intendedPackage}${intendedQuery ? `?${intendedQuery}` : ''}`
    : '/questionnaire'

  const navLink = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#3C3834] ${
      isActive ? 'text-[#A88A72]' : 'text-[#4A4540]'
    }`

  const links = (
    <>
      <NavLink to="/" end className={navLink} onClick={() => setMenuOpen(false)}>
        <Home className="h-4 w-4" strokeWidth={1.5} />
        בית
      </NavLink>
      <NavLink
        to="/questionnaire"
        className="flex items-center gap-1.5 whitespace-nowrap font-medium text-[#6E7257] transition-colors hover:text-[#585C45] max-lg:font-normal"
        onClick={() => setMenuOpen(false)}
      >
        <WandSparkles className="h-4 w-4 lg:hidden" strokeWidth={1.3} />
        העיצוב מתחיל כאן
      </NavLink>
      <NavLink to="/gift" className={navLink} onClick={() => setMenuOpen(false)}>
        <Gift className="h-4 w-4" strokeWidth={1.5} />
        שובר מתנה
      </NavLink>
      <NavLink to="/faq" className={navLink} onClick={() => setMenuOpen(false)}>
        לפני שרוכשים
      </NavLink>
      <NavLink to="/about" className={navLink} onClick={() => setMenuOpen(false)}>
        אודות
      </NavLink>
      {user && (
        <NavLink to="/account" className={navLink} onClick={() => setMenuOpen(false)}>
          <User className="h-4 w-4" strokeWidth={1.5} />
          האזור האישי
        </NavLink>
      )}
      {user ? (
        <button
          type="button"
          onClick={handleLogout}
          className="whitespace-nowrap rounded-md bg-[#B39A86] px-4 py-1.5 text-sm text-white transition-colors hover:bg-[#A28A76]"
        >
          התנתקות
        </button>
      ) : (
        <Link
          to="/login"
          onClick={() => setMenuOpen(false)}
          style={pending ? { visibility: 'hidden' } : undefined}
          className="whitespace-nowrap rounded-md bg-[#B39A86] px-4 py-1.5 text-sm text-white transition-colors hover:bg-[#A28A76]"
        >
          התחברות לאזור האישי
        </Link>
      )}
    </>
  )

  const cart = (
    <Link to={cartTarget} aria-label="סל הקניות" className="relative text-[#4A4540] hover:text-[#3C3834]">
      <ShoppingBag className="h-5 w-5" strokeWidth={1.5} />
      <span className="absolute -bottom-1 -left-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B39A86] px-1 text-[10px] leading-none text-white">
        {intendedPackage ? 1 : 0}
      </span>
    </Link>
  )

  return (
    <header className="sticky top-0 z-50 border-b border-[#EFEAE4] bg-white">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-[68px] sm:px-6 lg:px-8">
        <button
          type="button"
          className="text-[#4A403A] lg:hidden"
          aria-label={menuOpen ? 'סגירת התפריט' : 'תפריט'}
          aria-expanded={menuOpen}
          onClick={() => {
            setUserMenuOpen(false)
            setMenuOpen((open) => !open)
          }}
        >
          {menuOpen ? <X className="h-6 w-7" strokeWidth={1.5} /> : <MenuIcon />}
        </button>

        <Link
          to="/"
          aria-label="PETITE DREAMS"
          className="absolute left-1/2 shrink-0 -translate-x-1/2 lg:static lg:translate-x-0"
        >
          <img src="/assets/logo-designed-to-grow.png" alt="" className="h-12 w-auto sm:h-[52px]" />
        </Link>

        <div className="flex items-center gap-5 lg:hidden">
        <HelpHeaderButton />
        {user ? (
          <div className="relative lg:hidden">
            <button
              type="button"
              aria-label="מחובר, תפריט האזור האישי"
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              onClick={() => {
                setMenuOpen(false)
                setUserMenuOpen((open) => !open)
              }}
              className="relative text-[#5A544E] hover:text-[#3C3834]"
            >
              <User className="h-5 w-5" strokeWidth={1.6} />
              <span className="absolute -bottom-1 -left-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white text-[#5A544E]">
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            </button>
            {userMenuOpen && (
              <div role="menu" className="absolute top-9 left-0 z-50 w-44 overflow-hidden rounded-md border border-[#EFEAE4] bg-white py-1 text-sm shadow-[0_6px_20px_rgba(60,56,52,0.10)]">
                <Link role="menuitem" to="/account" onClick={closeMenus} className="flex items-center gap-2 px-4 py-2.5 text-[#4A4540] hover:bg-[#F9F7F4]">
                  <User className="h-4 w-4" strokeWidth={1.5} />
                  האזור האישי
                </Link>
                <button role="menuitem" type="button" onClick={handleLogout} className="flex w-full items-center gap-2 px-4 py-2.5 text-right text-[#4A4540] hover:bg-[#F9F7F4]">
                  <LogOut className="h-4 w-4" strokeWidth={1.5} />
                  התנתקות
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link to="/login" aria-label="התחברות לאזור האישי" style={pending ? { visibility: 'hidden' } : undefined} className="text-[#5A544E] hover:text-[#3C3834] lg:hidden">
            <User className="h-5 w-5" strokeWidth={1.6} />
          </Link>
        )}
        </div>

        <nav className="hidden items-center gap-7 text-sm lg:flex">
          {links}
          {cart}
        </nav>
      </div>

      {menuOpen && (
        // Mobile menu: one even column, icons to the right of the text, no dividers.
        <nav
          data-mobile-menu
          className="relative z-50 flex flex-col items-start gap-6 border-t border-[#EFEAE4] bg-white px-6 pt-6 pb-7 text-[17px] lg:hidden [&_svg]:h-[22px] [&_svg]:w-[22px] [&>a]:gap-3 [&>a:last-child]:mt-1 [&>a:last-child]:px-6 [&>a:last-child]:py-2.5 [&>a:last-child]:text-[16px] [&>button]:mt-1 [&>button]:px-6 [&>button]:py-2.5"
        >
          {links}
        </nav>
      )}
      {(menuOpen || userMenuOpen) && (
        // Tapping anywhere outside closes the menu; the page and its scroll stay as they are.
        <button
          type="button"
          aria-label="סגירת התפריט"
          tabIndex={-1}
          onClick={closeMenus}
          className="fixed inset-0 top-16 sm:top-[68px] z-40 cursor-default bg-[#3C3834]/10 lg:hidden"
        />
      )}
    </header>
  )
}
