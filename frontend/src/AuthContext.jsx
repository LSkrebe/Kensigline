import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  clearAuthTokenCache,
  fetchJsonSafe,
  readStoredSession,
  setAuthTokenCache,
  writeStoredSession,
} from './api.js'
import { DIRECT_REF, peekReferralRef, recordAttributionSignup } from './referralRef.js'

const AuthContext = createContext(undefined)

function applySession(session, setSession) {
  if (session?.access_token && session?.user?.id) {
    writeStoredSession(session)
    setSession(session)
    return
  }
  writeStoredSession(null)
  setSession(null)
}

async function postSession(path, email, password) {
  const res = await fetchJsonSafe(path, {
    method: 'POST',
    body: { email: email.trim(), password },
    timeoutMs: 20000,
  })
  if (res.ok && res.data?.check_email) {
    return { data: { user: null, session: null, checkEmail: true, message: res.data.message }, error: null }
  }
  if (!res.ok || !res.data?.access_token || !res.data?.user?.id) {
    const message = res.data?.message || 'Sign-in failed. Try again.'
    return { data: { user: null, session: null }, error: new Error(message) }
  }
  const session = {
    access_token: res.data.access_token,
    user: { id: res.data.user.id, email: res.data.user.email ?? null },
  }
  return { data: { user: session.user, session }, error: null }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const stored = readStoredSession()
    if (stored) {
      setAuthTokenCache(stored.access_token)
      setSession(stored)
    }
    setLoading(false)
    if (!stored?.access_token) return undefined

    let cancelled = false
    ;(async () => {
      const res = await fetchJsonSafe('/api/auth/me', { timeoutMs: 8000 })
      if (cancelled) return
      if (res.status === 401) {
        applySession(null, setSession)
        return
      }
      const id = res.data?.user?.sub || res.data?.user?.id
      if (res.ok && id) {
        applySession(
          {
            access_token: stored.access_token,
            user: { id, email: res.data.user.email ?? stored.user?.email ?? null },
          },
          setSession,
        )
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!session?.user?.id) return
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    void fetchJsonSafe(`/api/alerts/preferences?timezone=${encodeURIComponent(timezone)}`)
  }, [session?.user?.id])

  const signInWithPassword = useCallback(async (email, password) => {
    clearAuthTokenCache()
    const result = await postSession('/api/auth/login', email, password)
    if (result.data.session) {
      applySession(result.data.session, setSession)
      void recordAttributionSignup(peekReferralRef() || DIRECT_REF)
    }
    return result
  }, [])

  const signUpWithPassword = useCallback(async (email, password) => {
    clearAuthTokenCache()
    const result = await postSession('/api/auth/signup', email, password)
    if (result.data.session) {
      applySession(result.data.session, setSession)
      void recordAttributionSignup(peekReferralRef() || DIRECT_REF)
    }
    return result
  }, [])

  /** Use a session the server just returned, for example after setting a password. */
  const acceptSession = useCallback((data) => {
    if (!data?.access_token || !data?.user?.id) return false
    applySession({ access_token: data.access_token, user: { id: data.user.id, email: data.user.email ?? null } }, setSession)
    return true
  }, [])

  const signOut = useCallback(async () => {
    applySession(null, setSession)
    setLoading(false)
    return { error: null }
  }, [])

  const value = useMemo(
    () => ({
      configured: true,
      loading,
      session,
      user: session?.user ?? null,
      signInWithPassword,
      signUpWithPassword,
      acceptSession,
      signOut,
    }),
    [loading, session, signInWithPassword, signUpWithPassword, acceptSession, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (ctx === undefined) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
