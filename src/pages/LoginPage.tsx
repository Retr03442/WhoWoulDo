import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Eye, EyeOff, Flame, LoaderCircle, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

type AuthMode = 'login' | 'register'

function translateAuthError(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) {
    return 'Email o password non corretti.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Conferma la tua email prima di accedere.'
  }
  if (lower.includes('already registered') || lower.includes('already been registered')) {
    return 'Esiste già un account con questa email.'
  }
  if (lower.includes('password should be at least')) {
    return 'La password deve contenere almeno 6 caratteri.'
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
    return 'Inserisci un indirizzo email valido.'
  }
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return 'Troppi tentativi. Riprova tra qualche minuto.'
  }
  return message
}

export function LoginPage() {
  const { session, loading, isConfigured, signInWithEmail, signUpWithEmail } = useAuth()
  const [mode, setMode] = useState<AuthMode>('login')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!loading && session) {
    return <Navigate to="/" replace />
  }

  const switchMode = (nextMode: AuthMode) => {
    if (submitting || nextMode === mode) return
    setMode(nextMode)
    setError(null)
    setInfo(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setInfo(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Inserisci un indirizzo email valido.')
      return
    }
    if (mode === 'register' && !displayName.trim()) {
      setError('Inserisci un nome utente.')
      return
    }
    if (password.length < 6) {
      setError('La password deve contenere almeno 6 caratteri.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'login') {
        const result = await signInWithEmail(trimmedEmail, password)
        if (result.error) {
          setError(translateAuthError(result.error))
        }
      } else {
        const result = await signUpWithEmail(trimmedEmail, password, displayName)
        if (result.error) {
          setError(translateAuthError(result.error))
        } else if (result.needsEmailConfirmation) {
          setPassword('')
          setInfo(
            'Registrazione completata. Controlla la tua casella email e conferma il link per accedere.',
          )
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const isRegister = mode === 'register'

  return (
    <main className="safe-top safe-bottom flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-zinc-950 via-zinc-950 to-orange-950/40 px-5 py-8">
      <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl backdrop-blur sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 shadow-lg shadow-orange-900/40">
            <Flame className="h-9 w-9 text-white" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Spicy Ask</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Domande piccanti e divertenti, solo con i tuoi gruppi privati.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Accesso o registrazione"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-zinc-950 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            onClick={() => switchMode('login')}
            disabled={submitting}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${
              !isRegister
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Accedi
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            onClick={() => switchMode('register')}
            disabled={submitting}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${
              isRegister
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Registrati
          </button>
        </div>

        {!isConfigured && (
          <div className="mb-4 rounded-xl border border-amber-700/60 bg-amber-950/40 p-3 text-sm text-amber-300">
            Supabase non è configurato. Copia <code>.env.example</code> in <code>.env</code> e
            inserisci URL e anon key del progetto.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300"
          >
            {error}
          </div>
        )}

        {info && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-emerald-800/60 bg-emerald-950/40 p-3 text-sm text-emerald-300"
          >
            {info}
          </div>
        )}

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          {isRegister && (
            <div>
              <label htmlFor="displayName" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Nome utente
              </label>
              <div className="relative">
                <UserRound
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="displayName"
                  name="displayName"
                  type="text"
                  autoComplete="nickname"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Come vuoi essere chiamato"
                  maxLength={40}
                  disabled={submitting}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 py-3 pl-10 pr-3 text-base text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@esempio.com"
                disabled={submitting}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 py-3 pl-10 pr-3 text-base text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Password
            </label>
            <div className="relative">
              <LockKeyhole
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimo 6 caratteri"
                minLength={6}
                disabled={submitting}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 py-3 pl-10 pr-11 text-base text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || loading || !isConfigured}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {submitting
              ? isRegister
                ? 'Creazione account…'
                : 'Accesso in corso…'
              : isRegister
                ? 'Crea account'
                : 'Accedi'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-zinc-500">
          I tuoi dati vengono sincronizzati in modo sicuro su Supabase.
        </p>
      </div>
    </main>
  )
}
