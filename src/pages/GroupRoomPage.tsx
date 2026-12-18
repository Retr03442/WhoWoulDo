import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Flame,
  LoaderCircle,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react'
import { MemberAvatar } from '../components/MemberAvatar'
import { QuestionCard } from '../components/QuestionCard'
import { QuestionComposerModal } from '../components/QuestionComposerModal'
import { useAuth } from '../hooks/useAuth'
import { getGroupForUser } from '../lib/groups'
import { fetchGroupTopAuthor } from '../lib/interactions'
import { fetchHybridFeed } from '../lib/questions'
import type {
  Answer,
  AnswerReactions,
  FeedQuestion,
  GroupWithMembers,
} from '../types/database'

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function GroupRoomPage() {
  const { groupId } = useParams<{ groupId: string }>()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [group, setGroup] = useState<GroupWithMembers | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [feed, setFeed] = useState<FeedQuestion[]>([])
  const [feedLoading, setFeedLoading] = useState(true)
  const [feedError, setFeedError] = useState<string | null>(null)
  const [hideSpicy, setHideSpicy] = useState(false)
  const [composerOpen, setComposerOpen] = useState(false)
  const [topAuthorId, setTopAuthorId] = useState<string | null>(null)
  const feedRequestRef = useRef(0)
  const topAuthorRequestRef = useRef(0)
  const copyFeedbackTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current)
      }
    },
    [],
  )

  const userId = user?.id

  const refreshTopAuthor = useCallback(async () => {
    if (!groupId) {
      topAuthorRequestRef.current += 1
      setTopAuthorId(null)
      return
    }

    const requestId = ++topAuthorRequestRef.current
    try {
      const topAuthor = await fetchGroupTopAuthor(groupId)
      if (requestId === topAuthorRequestRef.current) {
        setTopAuthorId(topAuthor)
      }
    } catch {
      // Il badge non è critico: in caso di errore manteniamo l'ultimo valore noto.
    }
  }, [groupId])

  const loadGroup = useCallback(async () => {
    if (!groupId || !userId) {
      setGroup(null)
      setLoading(false)
      setError('Gruppo non valido o sessione scaduta.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const data = await getGroupForUser(groupId, userId)
      if (!data) {
        setGroup(null)
        setError('Non fai parte di questo gruppo oppure il gruppo non esiste più.')
      } else {
        setGroup(data)
      }
    } catch (err) {
      setGroup(null)
      setError(err instanceof Error ? err.message : 'Impossibile caricare la stanza.')
    } finally {
      setLoading(false)
    }
  }, [groupId, userId])

  const loadFeed = useCallback(
    async (silent = false) => {
      const requestId = ++feedRequestRef.current

      if (!groupId) {
        setFeed([])
        setFeedLoading(false)
        return
      }

      if (!silent) setFeedLoading(true)
      setFeedError(null)
      void refreshTopAuthor()
      try {
        const data = await fetchHybridFeed(groupId, hideSpicy)
        if (requestId !== feedRequestRef.current) return
        setFeed(data)
      } catch (err) {
        if (requestId !== feedRequestRef.current) return
        setFeedError(err instanceof Error ? err.message : 'Impossibile caricare il feed.')
      } finally {
        if (requestId === feedRequestRef.current) setFeedLoading(false)
      }
    },
    [groupId, hideSpicy, refreshTopAuthor],
  )

  useEffect(() => {
    void loadGroup()
  }, [loadGroup])

  useEffect(() => {
    void loadFeed()
  }, [loadFeed])

  const copyInviteCode = async () => {
    if (!group) return
    setCopyError(null)
    try {
      await navigator.clipboard.writeText(group.invite_code)
      setCopied(true)
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current)
      }
      copyFeedbackTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyFeedbackTimerRef.current = null
      }, 2000)
    } catch {
      setCopyError('Copia automatica non disponibile: tieni premuto sul codice e copialo manualmente.')
    }
  }

  const handleAnswered = useCallback(
    (questionId: string, answer: Answer) => {
      setFeed((current) =>
        current.map((question) => {
          if (question.id !== questionId) return question
          const otherAnswers = question.answers.filter(
            (existing) => existing.user_id !== answer.user_id,
          )
          return {
            ...question,
            answers: [...otherAnswers, { ...answer, profile: profile ?? null }],
          }
        }),
      )
      void refreshTopAuthor()
    },
    [profile, refreshTopAuthor],
  )

  const handleReactionsChanged = useCallback(
    (answerId: string, reactions: AnswerReactions) => {
      setFeed((current) =>
        current.map((question) => ({
          ...question,
          answers: question.answers.map((answer) =>
            answer.id === answerId ? { ...answer, reactions } : answer,
          ),
        })),
      )
      void refreshTopAuthor()
    },
    [refreshTopAuthor],
  )

  if (loading) {
    return (
      <main className="safe-top safe-bottom flex min-h-dvh items-center justify-center bg-zinc-950 text-zinc-400">
        <div className="flex items-center gap-2 text-sm">
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
          Caricamento stanza…
        </div>
      </main>
    )
  }

  if (error || !group || !user) {
    return (
      <main className="safe-top safe-bottom min-h-dvh bg-zinc-950 px-4 py-6 text-zinc-100">
        <div className="mx-auto max-w-md">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Torna ai gruppi
          </button>

          <div
            role="alert"
            className="mt-6 rounded-2xl border border-rose-800/60 bg-rose-950/40 p-5 text-sm text-rose-300"
          >
            <p>{error ?? 'Sessione scaduta: accedi di nuovo.'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void loadGroup()}
                className="rounded-lg border border-rose-700/60 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/40"
              >
                Riprova
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800"
              >
                Torna ai gruppi
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const topAuthorMember = topAuthorId
    ? group.members.find((member) => member.user_id === topAuthorId) ?? null
    : null
  const topAuthorName = topAuthorMember?.profile?.display_name ?? 'Membro'

  return (
    <main className="safe-top safe-bottom min-h-dvh bg-zinc-950 px-4 py-6 text-zinc-100">
      <div className="safe-fab-spacing mx-auto max-w-md">
        <header className="mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Gruppi
          </button>
          <span className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
            Stanza privata
          </span>
        </header>

        <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-orange-950/30 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-white">{group.name}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {group.member_count} {group.member_count === 1 ? 'membro' : 'membri'}
              </p>
              {topAuthorId && topAuthorMember && (
                <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-orange-300">
                  <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Autore Top: <span className="font-semibold">{topAuthorName}</span>
                  </span>
                </p>
              )}
            </div>
            <Flame className="h-6 w-6 shrink-0 text-orange-400" aria-hidden="true" />
          </div>

          <div className="mt-4 rounded-xl border border-zinc-700/70 bg-zinc-950/60 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              Codice invito
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-lg font-bold tracking-[0.18em] text-orange-300">
                {group.invite_code}
              </span>
              <button
                type="button"
                onClick={() => void copyInviteCode()}
                aria-label={copied ? 'Codice invito copiato' : 'Copia codice invito'}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  copied
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-orange-500/15 text-orange-300 hover:bg-orange-500/25'
                }`}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? 'Copiato!' : 'Copia codice'}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">
              Chi ha questo codice può entrare nel gruppo. Condividilo solo con chi vuoi.
            </p>
            <p
              role="status"
              aria-live="polite"
              className={`mt-1 min-h-4 text-[11px] font-medium text-emerald-300 transition-opacity ${
                copied ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {copied ? 'Codice invito copiato negli appunti.' : '\u00a0'}
            </p>
          </div>

          {copyError && (
            <p role="alert" className="mt-2 text-xs text-rose-300">
              {copyError}
            </p>
          )}
        </section>

        <section className="mt-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-300">
              Domande <span className="text-zinc-500">({feed.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => void loadFeed(true)}
              disabled={feedLoading}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${feedLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Aggiorna
            </button>
          </div>

          <div
            role="group"
            aria-label="Filtro domande Spicy"
            className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-zinc-900/70 p-1"
          >
            <button
              type="button"
              aria-pressed={!hideSpicy}
              onClick={() => setHideSpicy(false)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                !hideSpicy
                  ? 'bg-orange-500/20 text-orange-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Tutte
            </button>
            <button
              type="button"
              aria-pressed={hideSpicy}
              onClick={() => setHideSpicy(true)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                hideSpicy
                  ? 'bg-orange-500/20 text-orange-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              No Spicy
            </button>
          </div>

          {feedLoading && feed.length === 0 && (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Caricamento domande…
            </div>
          )}

          {feedError && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-800/60 bg-rose-950/40 p-4 text-sm text-rose-300"
            >
              <p>{feedError}</p>
              <button
                type="button"
                onClick={() => void loadFeed()}
                className="mt-3 rounded-lg border border-rose-700/60 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/40"
              >
                Riprova
              </button>
            </div>
          )}

          {!feedLoading && !feedError && feed.length === 0 && (
            <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/30 p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800 text-zinc-500">
                <Flame className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-200">
                {hideSpicy ? 'Nessuna domanda senza piccante' : 'Nessuna domanda ancora'}
              </h3>
              <p className="mx-auto mt-1 max-w-xs text-xs text-zinc-500">
                {hideSpicy
                  ? 'Disattiva il filtro “No Spicy” oppure crea una nuova domanda non spicy.'
                  : 'Tocca il pulsante + in basso per lanciare la prima domanda al gruppo.'}
              </p>
            </div>
          )}

          {!feedError && feed.length > 0 && (
            <ul className={`space-y-3 transition-opacity ${feedLoading ? 'opacity-60' : ''}`}>
              {feed.map((question) => (
                <li key={question.id}>
                  <QuestionCard
                    groupId={group.id}
                    question={question}
                    currentUserId={user.id}
                    onAnswered={handleAnswered}
                    onReactionsChanged={handleReactionsChanged}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-300">Membri</h2>
            <span className="text-xs text-zinc-500">{group.member_count}</span>
          </div>

          {group.members.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/30 p-4 text-center text-sm text-zinc-400">
              Ancora nessun membro registrato.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
              {group.members.map((member) => {
                const isMe = member.user_id === user.id
                const isCreator = member.user_id === group.created_by
                const isTopAuthor = member.user_id === topAuthorId

                return (
                  <li
                    key={member.id}
                    className={`flex items-center gap-3 p-3 ${isMe ? 'bg-orange-950/15' : ''}`}
                  >
                    <MemberAvatar
                      size="md"
                      name={member.profile?.display_name}
                      avatarUrl={member.profile?.avatar_url}
                      title={member.profile?.display_name ?? 'Membro'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-zinc-100">
                          {member.profile?.display_name ?? 'Membro'}
                        </p>
                        {isMe && (
                          <span className="rounded-md bg-zinc-700/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                            Tu
                          </span>
                        )}
                        {isCreator && (
                          <span className="flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                            <Crown className="h-3 w-3" aria-hidden="true" />
                            Creatore
                          </span>
                        )}
                        {isTopAuthor && (
                          <span className="flex items-center gap-1 rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-300">
                            <Crown className="h-3 w-3" aria-hidden="true" />
                            Autore Top
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500">
                        Entrato il {formatDate(member.joined_at)}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <p className="mt-6 text-center text-xs text-zinc-600">
          Spicy Ask · Solo i tuoi gruppi privati
        </p>
      </div>

      <button
        type="button"
        onClick={() => setComposerOpen(true)}
        aria-label="Crea una nuova domanda"
        className="safe-fab fixed left-1/2 z-40 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow-2xl shadow-orange-950/60 ring-4 ring-zinc-950 transition hover:brightness-110 active:scale-95"
      >
        <Plus className="h-7 w-7" aria-hidden="true" />
      </button>

      {composerOpen && (
        <QuestionComposerModal
          groupId={group.id}
          authorId={user.id}
          onClose={() => setComposerOpen(false)}
          onCreated={() => {
            void loadFeed(true)
          }}
        />
      )}
    </main>
  )
}
