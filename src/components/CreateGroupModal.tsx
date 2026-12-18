import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Check, Copy, Flame, LoaderCircle, Plus, X } from 'lucide-react'
import { createGroup } from '../lib/groups'
import { useAuth } from '../hooks/useAuth'
import type { Group } from '../types/database'

interface CreateGroupModalProps {
  onClose: () => void
  /** Chiamata appena il gruppo è creato, per aggiornare l'elenco in Home. */
  onCreated: (group: Group) => void
  /** Chiamata quando l'utente vuole aprire subito la stanza del gruppo. */
  onOpenGroup: (group: Group) => void
}

export function CreateGroupModal({
  onClose,
  onCreated,
  onOpenGroup,
}: CreateGroupModalProps) {
  const { user } = useAuth()
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<Group | null>(null)
  const [copied, setCopied] = useState(false)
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
    if (!name.trim()) {
      setError('Inserisci un nome per il gruppo.')
      return
    }

    setSubmitting(true)
    try {
      const group = await createGroup(name, user.id)
      setCreated(group)
      setCopied(false)
      onCreated(group)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Creazione del gruppo non riuscita.')
    } finally {
      setSubmitting(false)
    }
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Copia automatica non disponibile: tieni premuto sul codice e copialo manualmente.')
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
        aria-labelledby="create-group-title"
        onClick={(event) => event.stopPropagation()}
        className="safe-bottom-sheet w-full max-w-md rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 shadow-lg shadow-orange-950/40">
              <Flame className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 id="create-group-title" className="text-base font-bold text-white">
                {created ? 'Gruppo creato' : 'Crea un gruppo'}
              </h2>
              <p className="text-xs text-zinc-400">
                {created ? 'Invita chi vuoi con il codice' : 'Solo chi ha il codice può entrare'}
              </p>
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

        {created ? (
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <Check className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="text-sm text-zinc-300">
              <span className="font-semibold text-white">{created.name}</span> è pronto. Condividi
              questo codice invito:
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-500/40 bg-orange-950/30 px-4 py-3">
              <span className="font-mono text-xl font-bold tracking-[0.18em] text-orange-300">
                {created.invite_code}
              </span>
              <button
                type="button"
                onClick={() => void copyCode(created.invite_code)}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition active:scale-95 ${
                  copied
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-orange-500/15 text-orange-300 hover:bg-orange-500/25'
                }`}
                aria-label={copied ? 'Codice invito copiato' : 'Copia codice invito'}
              >
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copied ? 'Copiato!' : 'Copia'}
              </button>
            </div>
            <p
              role="status"
              aria-live="polite"
              className={`mb-4 mt-2 min-h-4 text-xs font-medium text-emerald-300 transition-opacity ${
                copied ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {copied ? 'Codice invito copiato negli appunti.' : '\u00a0'}
            </p>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onOpenGroup(created)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99]"
              >
                Apri la stanza
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl border border-zinc-800 px-4 py-3 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                Chiudi
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="group-name"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Nome del gruppo
              </label>
              <input
                ref={inputRef}
                id="group-name"
                name="groupName"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Es. Serata con gli amici"
                maxLength={60}
                disabled={submitting}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-3 text-base text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
              />
              <p className="mt-1.5 text-xs text-zinc-500">
                Nessuna moderazione: scegli il nome che preferisci.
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
              disabled={submitting || !name.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-5 w-5" aria-hidden="true" />
              )}
              {submitting ? 'Creazione…' : 'Crea gruppo'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
