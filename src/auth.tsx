import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { configurationError, isPreview, supabase } from './data/supabase'
import { ErrorMessage, Loading, Page } from './ui'

const AuthContext = createContext<{ session: Session | null; loading: boolean }>({ session: null, loading: true })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <AuthContext.Provider value={{ session, loading }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

export function RequirePassenger({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const { pathname, search } = useLocation()
  if (isPreview) return children
  if (configurationError) return <Page title="Account unavailable" description="The passenger service needs a configured backend."><ErrorMessage>{configurationError}</ErrorMessage></Page>
  if (loading) return <Loading />
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return children
}
