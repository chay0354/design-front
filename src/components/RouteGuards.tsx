import { useAiDesignState } from '../data/aiStyles'
import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { PageLoading } from './PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { isAdminHere } from '../utils/session'
import { useSiteTexts } from '../data/siteTexts'

/** Customer-facing routes — logged-in admins are sent to the admin panel. */
export function BlockAdmin({ children, allowAdminPreview = false }: { children: ReactNode; allowAdminPreview?: boolean }) {
  const { user, loading } = useAuth()
  const { editing } = useSiteTexts()
  const { open: aiDesign } = useAiDesignState()

  // The site agent reads each page in a hidden frame of the admin panel (?agentSnapshot=1).
  const params = new URLSearchParams(window.location.search)
  const snapshot = params.has('agentSnapshot')
  const adminPreview = allowAdminPreview && params.get('preview') === '1'
  if (loading && !editing && !aiDesign && !snapshot && !adminPreview && isAdminHere()) return <PageLoading />
  // Admins see customer pages only while editing the site texts, working with the site agent, or being read by it.
  if (!loading && user?.isAdmin && !editing && !aiDesign && !snapshot && !adminPreview) {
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
