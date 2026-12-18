import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Flame, LoaderCircle, Send, X } from 'lucide-react'
import { createCustomQuestion, MAX_QUESTION_LENGTH } from '../lib/questions'
import type { Question } from '../types/database'

interface QuestionComposerModalProps {
  groupId: string
  authorId: string
  onClose: () => void
  /** Chiamata quando la domanda è stata salvata nel gruppo attivo. */
  onCreated: (question: Question) => void
}

export function QuestionComposerModal({
  groupId,
  authorId,
  onClose,
  onCreated,
}: QuestionComposerModalProps) {
  const [text, setText] = useState('')
  const [isSpicy, setIsSpicy] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const focusTimer = window.setTimeout(() => textareaRef.current?.focus(), 60)
    return () => window.clearTimeout(focusTimer)
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const trimmed = text.trim()
  const remaining = MAX_QUESTION_LENGTH - text.length

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (!trimmed) {
      setError('Scrivi la domanda prima di inviarla.')
      return
    }

    setSubmitting(true)
    try {
      const question = await createCustomQuestion(groupId, authorId, trimmed, isSpicy)
      onCreated(question)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invio della domanda non riuscito.')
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
        aria-labelledby="question-composer-title"
        onClick={(event) => event.stopPropagation()}
        className="safe-bottom-sheet w-full max-w-md rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 shadow-lg shadow-orange-950/40">
              <Flame className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 id="question-composer-title" className="text-base font-bold text-white">
                Nuova domanda
              </h2>
              <p className="text-xs text-zinc-400">La vedranno subito tutti i membri del gruppo</p>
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
            <label
              htmlFor="question-text"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Domanda
            </label>
            <textarea
              ref={textareaRef}
              id="question-text"
              name="questionText"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Es. Qual è la cosa più imbarazzante che hai fatto per amore?"
              rows={4}
              maxLength={MAX_QUESTION_LENGTH}
              disabled={submitting}
              className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-3 text-base text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
            />
            <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-500">Nessuna moderazione: scrivi liberamente.</span>
              <span className={remaining < 30 ? 'text-orange-400' : 'text-zinc-500'}>
                {remaining}
              </span>
            </div>
          </div>

          <div
            className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
              isSpicy
                ? 'border-orange-500/50 bg-orange-950/30'
                : 'border-zinc-700 bg-zinc-950/40'
            }`}
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
                <span aria-hidden="true">🌶️</span>
                Domanda Spicy
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {isSpicy
                  ? 'Sarà marcata come piccante e nascosta dal filtro “No Spicy”.'
                  : 'Attiva lo switch se la domanda è bollente.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isSpicy}
              aria-label="Domanda Spicy"
              disabled={submitting}
              onClick={() => setIsSpicy((value) => !value)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:ring-offset-2 focus:ring-offset-zinc-900 disabled:opacity-60 ${
                isSpicy ? 'bg-orange-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  isSpicy ? 'translate-x-5' : 'translate-x-0'
                }`}
                aria-hidden="true"
              />
            </button>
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
            disabled={submitting || !trimmed}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            {submitting ? 'Invio…' : 'Invia al gruppo'}
          </button>
        </form>
      </div>
    </div>
  )
}
