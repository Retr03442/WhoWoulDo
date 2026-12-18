import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LoaderCircle, MessageCircle, Send, X } from 'lucide-react'
import { MemberAvatar } from './MemberAvatar'
import {
  MAX_COMMENT_LENGTH,
  addAnswerComment,
  fetchAnswerComments,
} from '../lib/interactions'
import type { AnswerCommentWithProfile, AnswerWithProfile } from '../types/database'

interface AnswerThreadDrawerProps {
  answer: AnswerWithProfile
  currentUserId: string
  onClose: () => void
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function AnswerThreadDrawer({
  answer,
  currentUserId,
  onClose,
}: AnswerThreadDrawerProps) {
  const [comments, setComments] = useState<AnswerCommentWithProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const listEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const answerAuthor = answer.profile?.display_name ?? 'Membro'
  const trimmed = text.trim()
  const remaining = MAX_COMMENT_LENGTH - text.length

  const loadComments = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await fetchAnswerComments(answer.id)
      setComments(data)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Impossibile caricare i commenti.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    fetchAnswerComments(answer.id)
      .then((data) => {
        if (active) setComments(data)
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Impossibile caricare i commenti.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const focusTimer = window.setTimeout(() => textareaRef.current?.focus(), 80)

    return () => {
      active = false
      window.clearTimeout(focusTimer)
    }
  }, [answer.id])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!loading && comments.length > 0) {
      listEndRef.current?.scrollIntoView({ block: 'end' })
    }
  }, [comments.length, loading])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitError(null)

    if (!trimmed) {
      setSubmitError('Scrivi un commento prima di inviarlo.')
      return
    }

    setSubmitting(true)
    try {
      const comment = await addAnswerComment(answer.id, currentUserId, trimmed)
      setComments((current) => [...current, comment])
      setText('')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Invio del commento non riuscito.')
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
        aria-labelledby="answer-thread-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border border-zinc-800 bg-zinc-900 shadow-2xl sm:max-h-[80dvh] sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 p-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="answer-thread-title" className="text-sm font-bold text-white">
                Thread della risposta
              </h2>
              <p className="truncate text-xs text-zinc-400">
                {comments.length} {comments.length === 1 ? 'commento' : 'commenti'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi thread"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="border-b border-zinc-800 bg-zinc-950/40 p-4">
          <div className="flex items-start gap-2.5">
            <MemberAvatar
              size="sm"
              name={answer.profile?.display_name}
              avatarUrl={answer.profile?.avatar_url}
              title={answerAuthor}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-200">{answerAuthor}</p>
              <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap break-words text-sm text-zinc-300">
                {answer.text}
              </p>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-400">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Caricamento commenti…
            </div>
          )}

          {!loading && loadError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300"
            >
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void loadComments()}
                className="mt-2 rounded-lg border border-rose-700/60 px-2.5 py-1 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/40"
              >
                Riprova
              </button>
            </div>
          )}

          {!loading && !loadError && comments.length === 0 && (
            <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-950/30 p-5 text-center">
              <p className="text-sm font-semibold text-zinc-200">Nessun commento ancora</p>
              <p className="mt-1 text-xs text-zinc-500">
                Apri tu il thread: scrivi la prima battuta su questa risposta.
              </p>
            </div>
          )}

          {!loading && !loadError && comments.length > 0 && (
            <ul className="space-y-3">
              {comments.map((comment) => {
                const isMine = comment.user_id === currentUserId
                const author = comment.profile?.display_name ?? 'Membro'
                return (
                  <li
                    key={comment.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
                      isMine
                        ? 'border-orange-500/30 bg-orange-950/20'
                        : 'border-zinc-800 bg-zinc-950/40'
                    }`}
                  >
                    <MemberAvatar
                      size="sm"
                      name={comment.profile?.display_name}
                      avatarUrl={comment.profile?.avatar_url}
                      title={author}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-zinc-200">
                          {isMine ? 'Tu' : author}
                        </p>
                        <span className="shrink-0 text-[10px] text-zinc-500">
                          {formatTime(comment.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-zinc-300">
                        {comment.text}
                      </p>
                    </div>
                  </li>
                )
              })}
              <div ref={listEndRef} />
            </ul>
          )}
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="safe-bottom-form space-y-2 border-t border-zinc-800 p-4"
          noValidate
        >
          <label htmlFor={`comment-${answer.id}`} className="sr-only">
            Scrivi un commento
          </label>
          <textarea
            ref={textareaRef}
            id={`comment-${answer.id}`}
            name="commentText"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Scrivi un commento…"
            rows={2}
            maxLength={MAX_COMMENT_LENGTH}
            disabled={submitting}
            className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
          />

          {submitError && (
            <p role="alert" className="text-xs text-rose-300">
              {submitError}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${remaining < 30 ? 'text-orange-400' : 'text-zinc-500'}`}>
              {remaining} caratteri
            </span>
            <button
              type="submit"
              disabled={submitting || !trimmed}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-600 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {submitting ? 'Invio…' : 'Commenta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
