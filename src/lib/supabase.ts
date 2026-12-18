import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** True only when both required Supabase env variables are provided. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// Fallback values keep the app renderable (and the build green) when the
// environment is not configured yet. Requests fail at runtime instead of
// crashing at module load.
export const supabase = createClient(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
)
