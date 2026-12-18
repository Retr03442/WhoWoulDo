import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Profile } from '../types/profile'

export interface AuthActionResult {
  error: string | null
  needsEmailConfirmation?: boolean
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  profileLoading: boolean
  profileError: string | null
  isConfigured: boolean
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<AuthActionResult>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function profileFromUser(user: User): Profile {
  const metadata = user.user_metadata as Record<string, unknown>
  const displayName =
    (typeof metadata.display_name === 'string' && metadata.display_name.trim()) ||
    (typeof metadata.full_name === 'string' && metadata.full_name.trim()) ||
    user.email?.split('@')[0] ||
    null

  return {
    id: user.id,
    email: user.email ?? null,
    display_name: displayName,
    avatar_url: null,
    total_questions_created: 0,
    total_reactions_received: 0,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const user = session?.user ?? null

  // Crea il profilo al primo accesso e lo aggiorna ai login successivi senza
  // azzerare le statistiche di gamification già accumulate.
  useEffect(() => {
    if (!user) {
      setProfile(null)
      setProfileError(null)
      setProfileLoading(false)
      return
    }

    let active = true
    const localProfile = profileFromUser(user)
    setProfile(localProfile)
    setProfileLoading(true)
    setProfileError(null)

    if (!isSupabaseConfigured) {
      setProfileError('Supabase non configurato: impossibile sincronizzare il profilo.')
      setProfileLoading(false)
      return
    }

    const syncProfile = async () => {
      const { data: existing, error: selectError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()

      if (!active) return

      if (selectError) {
        setProfileError(selectError.message)
        setProfileLoading(false)
        return
      }

      if (existing) {
        const { data, error } = await supabase
          .from('profiles')
          .update({
            email: localProfile.email,
            display_name: localProfile.display_name ?? (existing as Profile).display_name ?? 'Utente',
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id)
          .select()
          .single()

        if (!active) return

        if (error) {
          setProfileError(error.message)
        } else if (data) {
          setProfile(data as Profile)
        }
        setProfileLoading(false)
        return
      }

      // `ignoreDuplicates` rende la creazione idempotente (es. doppio effect in
      // React StrictMode o login concorrenti) senza sovrascrivere le statistiche.
      const { error: insertError } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          email: localProfile.email,
          display_name: localProfile.display_name ?? 'Utente',
          avatar_url: null,
          total_questions_created: 0,
          total_reactions_received: 0,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      )

      if (!active) return

      if (insertError) {
        setProfileError(insertError.message)
        setProfileLoading(false)
        return
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!active) return

      if (error) {
        setProfileError(error.message)
      } else if (data) {
        setProfile(data as Profile)
      }
      setProfileLoading(false)
    }

    void syncProfile()

    return () => {
      active = false
    }
  }, [user])

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured) {
        return { error: 'Supabase non configurato: imposta le variabili in .env' }
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      return { error: error?.message ?? null }
    },
    [],
  )

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
    ): Promise<AuthActionResult> => {
      if (!isSupabaseConfigured) {
        return { error: 'Supabase non configurato: imposta le variabili in .env' }
      }
      const trimmedEmail = email.trim()
      const trimmedName = displayName.trim()
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            display_name: trimmedName || trimmedEmail.split('@')[0] || null,
          },
        },
      })

      if (error) {
        return { error: error.message }
      }
      return { error: null, needsEmailConfirmation: !data.session }
    },
    [],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      loading,
      profileLoading,
      profileError,
      isConfigured: isSupabaseConfigured,
      signInWithEmail,
      signUpWithEmail,
      signOut,
    }),
    [
      session,
      user,
      profile,
      loading,
      profileLoading,
      profileError,
      signInWithEmail,
      signUpWithEmail,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
