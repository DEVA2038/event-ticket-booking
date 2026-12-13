import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setAccessToken, setSessionExpiredHandler } from '../api/client'
import type { User } from '../types'

export interface AuthContextValue {
  user: User | null
  /** 'loading' until the first silent-refresh attempt finishes, so protected routes don't flash a redirect. */
  status: 'loading' | 'ready'
  login: (email: string, password: string) => Promise<User>
  register: (name: string, email: string, password: string) => Promise<User>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready'>('loading')

  const clearSession = useCallback(() => {
    setAccessToken(null)
    setUser(null)
    queryClient.clear() // never show one user's cached bookings to the next
  }, [queryClient])

  // Persistence: the httpOnly refresh cookie restores the session after a reload.
  useEffect(() => {
    let active = true
    api.refresh().then((session) => {
      if (!active) return
      setUser(session?.user ?? null)
      setStatus('ready')
    })
    return () => { active = false }
  }, [])

  useEffect(() => setSessionExpiredHandler(clearSession), [clearSession])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    status,
    login: async (email, password) => {
      const session = await api.login(email, password)
      setAccessToken(session.access_token)
      setUser(session.user)
      return session.user
    },
    register: async (name, email, password) => {
      const session = await api.register(name, email, password)
      setAccessToken(session.access_token)
      setUser(session.user)
      return session.user
    },
    logout: async () => {
      try { await api.logout() } finally { clearSession() }
    },
  }), [user, status, clearSession])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
