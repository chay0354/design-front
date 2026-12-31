import { ErrorBoundary } from './components/ErrorBoundary'
import { useLayoutEffect, type ReactNode } from 'react'
import { onRouteChange } from './utils/appVersion'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { DataProvider } from './contexts/DataContext'
import { AboutPage } from './pages/AboutPage'
import { FaqPage } from './pages/FaqPage'
import { AccountPage } from './pages/AccountPage'
import { FamilyPage } from './pages/FamilyPage'
import { AdminCollagePage } from './pages/AdminCollagePage'
import { CollageViewPage } from './pages/CollageViewPage'
import { AdminPage } from './pages/AdminPage'
import { LandingPage } from './pages/LandingPage'
import { PackageDetailPage } from './pages/PackageDetailPage'
import { PackagePreviewPage } from './pages/PackagePreviewPage'
import { LoginPage } from './pages/LoginPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { QuestionnairePage } from './pages/QuestionnairePage'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import { TipsPage } from './pages/TipsPage'
import { SiteTextsBar } from './components/SiteTextsBar'
import { AiDesignAssistant, AiStylesLayer } from './components/AiDesignAssistant'
import { useSiteTexts } from './data/siteTexts'
import { TextReplacementsLayer } from './data/textReplacements'
import { BlockAdmin, RequireAdmin, RequireUser } from './components/RouteGuards'
import { ConsentBanner } from './components/ConsentBanner'
import { HelpChat } from './components/HelpChat'
import { UploadTray } from './components/UploadTray'
import { GiftVoucherPage } from './pages/GiftVoucherPage'
import { GiftVoucherViewPage } from './pages/GiftVoucherViewPage'
import { GiftRedeemPage, GiftStartPage } from './pages/GiftRedeemPage'
import { GuidePage } from './pages/GuidePage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { captureFriendCodeFromUrl, captureReferralFromUrl } from './utils/tracking'

captureReferralFromUrl()
captureFriendCodeFromUrl()
// A link opened from an email or WhatsApp starts at the top of its page; the browser must not restore an old scroll position (QA-05).
if (typeof history !== 'undefined' && 'scrollRestoration' in history) history.scrollRestoration = 'manual'

function ScrollToTop() {
  const { pathname, search } = useLocation()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname, search])
  useLayoutEffect(() => {
    onRouteChange()
  }, [pathname])
  return null
}

/** Holds the drawing (not the loading) of the site until the studio's saved texts and styles are known. */
function SiteFrame({ children }: { children: ReactNode }) {
  const { ready } = useSiteTexts()
  return <div className={`min-h-screen bg-[#FDFCFB] text-[#4A4A4A] ${ready ? '' : 'pd-site-waiting'}`}>{children}</div>
}

function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <BrowserRouter>
          <ScrollToTop />
          <SiteTextsBar />
          <AiStylesLayer />
          <TextReplacementsLayer />
          <AiDesignAssistant />
          <SiteFrame>
            <RouteErrorBoundary>
            <Routes>
            <Route
              path="/"
              element={
                <BlockAdmin>
                  <LandingPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/questionnaire"
              element={
                <BlockAdmin>
                  <QuestionnairePage />
                </BlockAdmin>
              }
            />
            <Route
              path="/preview/recommended"
              element={
                <BlockAdmin allowAdminPreview>
                  <PackagePreviewPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/about"
              element={
                <BlockAdmin>
                  <AboutPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/faq"
              element={
                <BlockAdmin>
                  <FaqPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/login"
              element={
                <BlockAdmin>
                  <LoginPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/account"
              element={
                <RequireUser>
                  <AccountPage />
                </RequireUser>
              }
            />
            <Route
              path="/account/family"
              element={
                <RequireUser>
                  <FamilyPage />
                </RequireUser>
              }
            />
            {/* QA 22.12: the old allocation wizard and the grow page lead into My Family (one management place). */}
            <Route path="/account/grow" element={<Navigate to="/account/family" replace />} />
            <Route path="/account/rooms" element={<Navigate to="/account/family" replace />} />
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <AdminPage />
                </RequireAdmin>
              }
            />
            <Route
              path="/collage/:collageId"
              element={<CollageViewPage />}
            />
            <Route
              path="/admin/collage"
              element={
                <RequireAdmin>
                  <AdminCollagePage />
                </RequireAdmin>
              }
            />
            {/* My Room Story: an address of its own per room, whatever package the room has now. */}
            <Route
              path="/room-story/:roomKey"
              element={
                <RequireUser>
                  <PackageDetailPage storyPage />
                </RequireUser>
              }
            />
            <Route
              path="/package/:packageId"
              element={
                <RequireUser allowAdminPreview>
                  <PackageDetailPage />
                </RequireUser>
              }
            />
            <Route
              path="/tips"
              element={
                <BlockAdmin>
                  <TipsPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/terms"
              element={
                <BlockAdmin>
                  <TermsPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/privacy"
              element={
                <BlockAdmin>
                  <PrivacyPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/checkout/:packageId"
              element={
                <RequireUser>
                  <CheckoutPage />
                </RequireUser>
              }
            />
            <Route
              path="/gift"
              element={
                <BlockAdmin>
                  <GiftVoucherPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/gift/voucher/:voucherId"
              element={
                // A gift can be bought without an account; the server decides who may open the voucher.
                <GiftVoucherViewPage />
              }
            />
            <Route
              path="/gift/redeem/:code"
              element={
                <BlockAdmin>
                  <GiftRedeemPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/gift/start/:code"
              element={
                <BlockAdmin>
                  <GiftStartPage />
                </BlockAdmin>
              }
            />
            <Route
              path="/guides/:guideId"
              element={
                <RequireUser>
                  <GuidePage />
                </RequireUser>
              }
            />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </RouteErrorBoundary>
            <ConsentBanner />
            <HelpChat />
            <UploadTray />
          </SiteFrame>
        </BrowserRouter>
      </DataProvider>
    </AuthProvider>
  )
}
