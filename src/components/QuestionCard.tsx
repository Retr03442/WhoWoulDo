import { useState, type FormEvent } from 'react'
import { Flame, LoaderCircle, Lock, MessageCircle, Send } from 'lucide-react'
import { MemberAvatar } from './MemberAvatar'
import { AnswerThreadDrawer } from './AnswerThreadDrawer'
import { MAX_ANSWER_LENGTH, submitAnswer } from '../lib/questions'
import {
  QUICK_REACTIONS,
  countReactions,
  normalizeReactions,
  toggleReaction,
} from '../lib/interactions'
import type { Answer, AnswerReactions, AnswerWithProfile, FeedQuestion } from '../types/database'

interface QuestionCardProps {
  groupId: string
  question: FeedQuestion
  currentUserId: string
  /** Notifica il genitore per sbloccare subito le risposte senza ricaricare il feed. */
  onAnswered: (questionId: string, answer: Answer) => void
  /** Propaga al genitore le reazioni aggiornate di una risposta. */
  onReactionsChanged: (answerId: string, reactions: AnswerReactions) => void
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

interface AnswerRowProps {
  answer: AnswerWithProfile
  currentUserId: string
  highlight?: boolean
  /** False per le risposte ancora bloccate (sfocate): niente reazioni/thread. */
  interactive: boolean
  onToggleReaction: (answerId: string, emoji: string) => Promise<void>
  onOpenThread: (answerId: string) => void
}

function AnswerRow({
  answer,
  currentUserId,
  highlight = false,
  interactive,
  onToggleReaction,
  onOpenThread,
}: AnswerRowProps) {
  const [pendingEmoji, setPendingEmoji] = useState<string | null>(null)
  const [reactionError, setReactionError] = useState<string | null>(null)

  const reactions = normalizeReactions(answer.reactions)
  const authorName = answer.profile?.display_name ?? 'Membro'

  const handleReactionClick = async (emoji: string) => {
    if (!interactive || pendingEmoji) return
    setPendingEmoji(emoji)
    setReactionError(null)
    try {
      await onToggleReaction(answer.id, emoji)
    } catch (err) {
      setReactionError(err instanceof Error ? err.message : 'Reazione non salvata. Riprova.')
    } finally {
      setPendingEmoji(null)
    }
  }

  return (
    <div
      className={`rounded-xl border p-2.5 ${
        highlight
          ? 'border-orange-500/30 bg-orange-950/20'
          : 'border-zinc-800 bg-zinc-950/40'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <MemberAvatar
          size="sm"
          name={answer.profile?.display_name}
          avatarUrl={answer.profile?.avatar_url}
          title={authorName}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-xs font-semibold text-zinc-200">{authorName}</p>
            <span className="shrink-0 text-[10px] text-zinc-500">
              {formatTime(answer.created_at)}
            </span>
          </div>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-zinc-300">
            {answer.text}
          </p>
        </div>
      </div>

      {interactive && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-zinc-800/70 pt-2">
          {QUICK_REACTIONS.map((emoji) => {
            const users = reactions[emoji] ?? []
            const count = users.length
            const active = users.includes(currentUserId)
            const pending = pendingEmoji === emoji
            return (
              <button
                key={emoji}
                type="button"
                aria-pressed={active}
                aria-label={`Reagisci con ${emoji}${count > 0 ? ` (${count})` : ''}`}
                disabled={pendingEmoji !== null}
                onClick={() => void handleReactionClick(emoji)}
                className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs leading-none transition active:scale-95 disabled:opacity-60 ${
                  active
                    ? 'border-orange-500/60 bg-orange-500/20 text-orange-200'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800'
                }`}
              >
                <span aria-hidden="true">{emoji}</span>
                {count > 0 && <span className="text-[10px] font-semibold">{count}</span>}
                {pending && (
                  <LoaderCircle className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                )}
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => onOpenThread(answer.id)}
            className="ml-auto flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:bg-zinc-800 active:scale-95"
          >
            <MessageCircle className="h-3 w-3" aria-hidden="true" />
            Commenta
          </button>
        </div>
      )}

      {interactive && reactionError && (
        <p role="alert" className="mt-1.5 text-[11px] text-rose-300">
          {reactionError}
        </p>
      )}
    </div>
  )
}

export function QuestionCard({
  groupId,
  question,
  currentUserId,
  onAnswered,
  onReactionsChanged,
}: QuestionCardProps) {
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [threadAnswerId, setThreadAnswerId] = useState<string | null>(null)

  const ownAnswer = question.answers.find((answer) => answer.user_id === currentUserId) ?? null
  const otherAnswers = question.answers.filter((answer) => answer.user_id !== currentUserId)
  const answersUnlocked = ownAnswer !== null
  const trimmed = text.trim()
  const answerInputId = `answer-${question.id}`

  const totalAnswers = question.answers.length
  const totalReactions = question.answers.reduce(
    (total, answer) => total + countReactions(answer.reactions),
    0,
  )

  const threadAnswer =
    threadAnswerId !== null
      ? question.answers.find((answer) => answer.id === threadAnswerId) ?? null
      : null

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (!trimmed) {
      setError('Scrivi la tua risposta prima di inviarla.')
      return
    }

    setSubmitting(true)
    try {
      const answer = await submitAnswer(groupId, question.id, currentUserId, trimmed)
      setText('')
      onAnswered(question.id, answer)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invio della risposta non riuscito.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleReaction = async (answerId: string, emoji: string) => {
    const reactions = await toggleReaction(answerId, currentUserId, emoji)
    onReactionsChanged(answerId, reactions)
  }

  return (
    <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {question.is_spicy && (
          <span className="flex items-center gap-1 rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-300">
            <Flame className="h-3 w-3" aria-hidden="true" />
            Spicy
          </span>
        )}
        <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
          {question.is_custom ? 'Domanda del gruppo' : 'Domanda ufficiale'}
        </span>
      </div>

      <h3 className="mt-2 text-base font-semibold leading-snug text-zinc-100">{question.text}</h3>

      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
        {question.is_custom ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <MemberAvatar
              size="sm"
              name={question.author?.display_name}
              avatarUrl={question.author?.avatar_url}
              title={question.author?.display_name ?? 'Membro'}
            />
            <span className="truncate">
              {question.author_id === currentUserId
                ? 'Tu'
                : question.author?.display_name ?? 'Membro'}
            </span>
          </span>
        ) : (
          <span>Dal mazzo ufficiale</span>
        )}
        <span className="shrink-0">{formatTime(question.created_at)}</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-400">
        <span className="flex items-center gap-1">
          <MessageCircle className="h-3 w-3" aria-hidden="true" />
          {totalAnswers} {totalAnswers === 1 ? 'risposta' : 'risposte'}
        </span>
        <span aria-hidden="true" className="text-zinc-600">
          •
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true">🔥</span>
          {totalReactions} {totalReactions === 1 ? 'reazione' : 'reazioni'}
        </span>
      </div>

      {ownAnswer ? (
        <div className="mt-3">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-orange-300">
            La tua risposta
          </p>
          <AnswerRow
            answer={ownAnswer}
            currentUserId={currentUserId}
            highlight
            interactive
            onToggleReaction={handleToggleReaction}
            onOpenThread={setThreadAnswerId}
          />
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-3 space-y-2" noValidate>
          <label htmlFor={answerInputId} className="sr-only">
            La tua risposta
          </label>
          <textarea
            id={answerInputId}
            name="answerText"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Scrivi la tua risposta…"
            rows={2}
            maxLength={MAX_ANSWER_LENGTH}
            disabled={submitting}
            className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:opacity-60"
          />

          {error && (
            <p role="alert" className="text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[11px] text-zinc-500">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Rispondi per sbloccare le risposte del gruppo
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
              {submitting ? 'Invio…' : 'Rispondi'}
            </button>
          </div>
        </form>
      )}

      {answersUnlocked ? (
        <div className="mt-3">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
            Risposte del gruppo ({otherAnswers.length})
          </p>
          {otherAnswers.length === 0 ? (
            <p className="flex items-center gap-1.5 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/40 p-2.5 text-xs text-zinc-500">
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Nessun altro ha ancora risposto. Torna più tardi.
            </p>
          ) : (
            <div className="space-y-2">
              {otherAnswers.map((answer) => (
                <AnswerRow
                  key={answer.id}
                  answer={answer}
                  currentUserId={currentUserId}
                  interactive
                  onToggleReaction={handleToggleReaction}
                  onOpenThread={setThreadAnswerId}
                />
              ))}
            </div>
          )}
        </div>
      ) : otherAnswers.length > 0 ? (
        <div className="relative mt-3">
          <div
            aria-hidden="true"
            className="pointer-events-none space-y-2 opacity-40 blur-[3px] select-none"
          >
            {otherAnswers.map((answer) => (
              <AnswerRow
                key={answer.id}
                answer={answer}
                currentUserId={currentUserId}
                interactive={false}
                onToggleReaction={handleToggleReaction}
                onOpenThread={setThreadAnswerId}
              />
            ))}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl bg-zinc-950/50 p-3 text-center">
            <Lock className="h-4 w-4 text-zinc-300" aria-hidden="true" />
            <p className="text-xs font-semibold text-zinc-200">
              Rispondi per sbloccare le risposte del gruppo
            </p>
            <p className="text-[11px] text-zinc-400">
              {otherAnswers.length} {otherAnswers.length === 1 ? 'risposta in attesa' : 'risposte in attesa'}
            </p>
          </div>
        </div>
      ) : null}

      {threadAnswer && (
        <AnswerThreadDrawer
          key={threadAnswer.id}
          answer={threadAnswer}
          currentUserId={currentUserId}
          onClose={() => setThreadAnswerId(null)}
        />
      )}
    </article>
  )
}
