import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './auth'
import { supabase } from '../lib/supabase'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [store, setStore] = useState(null)
  const [storeFor, setStoreFor] = useState(null)
  const [storeError, setStoreError] = useState('')
  const requestRef = useRef(0)

  const fetchStoreFor = useCallback(async (userId) => {
    const requestId = ++requestRef.current
    if (!userId) return { data: null, error: null }

    const { data, error } = await supabase
      .from('stores')
      .select('*')
      .eq('owner_id', userId)
      .maybeSingle()

    if (requestRef.current !== requestId) return { data: null, error: null }

    if (error) {
      setStore(null)
      setStoreError(error.message)
      setStoreFor(userId)
      return { data: null, error }
    }

    setStore(data ?? null)
    setStoreError('')
    setStoreFor(userId)
    return { data: data ?? null, error: null }
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSession(data.session ?? null)
        setUser(data.session?.user ?? null)
        setAuthLoading(false)
      })
      .catch(() => {
        if (!active) return
        setSession(null)
        setUser(null)
        setAuthLoading(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null)
      setUser(nextSession?.user ?? null)
      setAuthLoading(false)
      if (!nextSession) {
        requestRef.current += 1
        setStore(null)
        setStoreFor(null)
        setStoreError('')
      }
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const userId = user?.id

  useEffect(() => {
    if (userId) fetchStoreFor(userId)
  }, [userId, fetchStoreFor])

  const signIn = useCallback(async (email, password) => {
    const result = await supabase.auth.signInWithPassword({ email, password })
    if (!result.error && result.data.session) {
      setSession(result.data.session)
      setUser(result.data.session.user)
    }
    return result
  }, [])

  const signUp = useCallback(async (email, password) => {
    const result = await supabase.auth.signUp({ email, password })
    if (!result.error && result.data.session) {
      setSession(result.data.session)
      setUser(result.data.session.user)
    }
    return result
  }, [])

  const signOut = useCallback(async () => {
    let result
    try {
      // scope local borra la sesión del dispositivo aunque falle la revocación en red.
      result = await supabase.auth.signOut({ scope: 'local' })
    } catch (error) {
      result = { error }
    }

    requestRef.current += 1
    setSession(null)
    setUser(null)
    setStore(null)
    setStoreFor(null)
    setStoreError('')
    return result
  }, [])

  const refreshStore = useCallback(
    () =>
      userId
        ? fetchStoreFor(userId)
        : Promise.resolve({ data: null, error: null }),
    [fetchStoreFor, userId],
  )

  const storeLoading = Boolean(userId) && storeFor !== userId
  const storeReady = !userId || storeFor === userId
  const effectiveStore = storeReady ? store : null

  const value = useMemo(
    () => ({
      session,
      user,
      store: effectiveStore,
      authLoading,
      storeLoading,
      storeReady,
      storeError,
      signIn,
      signUp,
      signOut,
      refreshStore,
    }),
    [
      session,
      user,
      effectiveStore,
      authLoading,
      storeLoading,
      storeReady,
      storeError,
      signIn,
      signUp,
      signOut,
      refreshStore,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
