import { useAiDesignState } from '../data/aiStyles'
import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { PageLoading } from './PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { useSiteTexts } from '../data/siteTexts'

/** Customer-facing routes — logged-in admins are sent to the admin panel. */
export function BlockAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { editing } = useSiteTexts()
  const { open: aiDesign } = useAiDesignState()

  // Admins see customer pages only while editing the site texts or working with the AI design assistant.
  if (!loading && user?.isAdmin && !editing && !aiDesign) {
    return <Navigate to="/admin" replace />
  }

  return children
}

/** Admin panel only — requires an authenticated admin user. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()

  if (loading) {
    return <PageLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!user.isAdmin) {
    return <Navigate to="/" replace />
  }

  return children
}

/** Customer account routes — regular users only (admins may open them with ?preview=1 when allowAdminPreview). */
export function RequireUser({ children, allowAdminPreview = false }: { children: ReactNode; allowAdminPreview?: boolean }) {
  const { user, loading } = useAuth()
  const adminPreview = allowAdminPreview && new URLSearchParams(window.location.search).get('preview') === '1'

  if (loading) {
    return <PageLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (user.isAdmin && !adminPreview) {
    return <Navigate to="/admin" replace />
  }

  return children
}
