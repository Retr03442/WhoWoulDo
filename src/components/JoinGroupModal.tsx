import { useEffect, useRef, useState, type FormEvent } from 'react'
import { KeyRound, LoaderCircle, LogIn, X } from 'lucide-react'
import { isValidInviteCode, joinGroupByCode, normalizeInviteCode } from '../lib/groups'
import { useAuth } from '../hooks/useAuth'
import type { Group } from '../types/database'

interface JoinGroupModalProps {
  onClose: () => void
  /** Chiamata quando l'utente è entrato nel gruppo. */
  onJoined: (group: Group) => void
}

export function JoinGroupModal({ onClose, onJoined }: JoinGroupModalProps) {
  const { user } = useAuth()
  const [code, setCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60)
    return () => window.clearTimeout(focusTimer)
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (!user) {
      setError('Sessione non valida: accedi di nuovo.')
      return
    }

    const normalized = normalizeInviteCode(code)
    if (!normalized) {
      setError('Inserisci il codice invito del gruppo.')
      return
    }
    if (!isValidInviteCode(normalized)) {
      setError('Codice non valido. Il formato corretto è SPICY-4829.')
      return
    }

    setSubmitting(true)
    try {
      const group = await joinGroupByCode(normalized, user.id)
      onJoined(group)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ingresso nel gruppo non riuscito.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-group-title"
        onClick={(event) => event.stopPropagation()}
        className="safe-bottom-sheet w-full max-w-md rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800 text-orange-300">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="join-group-title" className="text-base font-bold text-white">
                Entra con un codice
              </h2>
              <p className="text-xs text-zinc-400">Il codice te lo condivide chi ha creato il gruppo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="invite-code" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Codice invito
            </label>
            <input
              ref={inputRef}
              id="invite-code"
              name="inviteCode"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="SPICY-4829"
              maxLength={20}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              disabled={submitting}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-3 text-center font-mono text-lg tracking-[0.18em] text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
            />
            <p className="mt-1.5 text-xs text-zinc-500">
              Maiuscole e minuscole non contano: puoi incollarlo così com'è.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !code.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <LogIn className="h-5 w-5" aria-hidden="true" />
            )}
            {submitting ? 'Ingresso…' : 'Entra nel gruppo'}
          </button>
        </form>
      </div>
    </div>
  )
}
