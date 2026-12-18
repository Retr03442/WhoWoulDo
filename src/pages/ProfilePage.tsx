import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronRight,
  Flame,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { fetchUserProfileStats, type UserProfileStats } from '../lib/interactions'

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function ProfilePage() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState<UserProfileStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const userId = user?.id

  const loadStats = useCallback(async () => {
    if (!userId) {
      setStats(null)
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const data = await fetchUserProfileStats(userId)
      setStats(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile caricare le statistiche del profilo.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const displayName = profile?.display_name ?? user?.email ?? 'Utente'
  const email = profile?.email ?? user?.email ?? null

  return (
    <main className="safe-top safe-bottom min-h-dvh bg-zinc-950 px-4 py-6 text-zinc-100">
      <div className="mx-auto max-w-md">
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
            Profilo
          </span>
        </header>

        <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-orange-950/30 p-5">
          <div className="flex items-center gap-3">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt=""
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-full border border-zinc-700 object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-400">
                <UserRound className="h-6 w-6" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-white">{displayName}</h1>
              {email && <p className="truncate text-xs text-zinc-400">{email}</p>}
            </div>
          </div>
          <p className="mt-4 text-sm text-zinc-400">
            Qui trovi l&apos;engagement delle domande che hai lanciato nei tuoi gruppi privati.
          </p>
        </section>

        <section className="mt-4">
          {loading && (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Caricamento statistiche…
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-800/60 bg-rose-950/40 p-4 text-sm text-rose-300"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadStats()}
                className="mt-3 rounded-lg border border-rose-700/60 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/40"
              >
                Riprova
              </button>
            </div>
          )}

          {!loading && !error && stats && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 text-center">
                  <p className="text-2xl font-bold text-white">{stats.totalQuestions}</p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                    Domande create
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 text-center">
                  <p className="text-2xl font-bold text-orange-300">{stats.totalAnswersReceived}</p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                    Risposte ricevute
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 text-center">
                  <p className="text-2xl font-bold text-rose-300">{stats.totalReactionsReceived}</p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                    Reazioni totali
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-300">
                    Le tue domande <span className="text-zinc-500">({stats.questions.length})</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => void loadStats()}
                    disabled={loading}
                    className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Aggiorna
                  </button>
                </div>

                {stats.questions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/30 p-6 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800 text-zinc-500">
                      <Flame className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-200">Nessuna domanda creata</h3>
                    <p className="mx-auto mt-1 max-w-xs text-xs text-zinc-500">
                      Entra in un gruppo e tocca il pulsante + per lanciare la tua prima domanda.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="mt-4 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99]"
                    >
                      Vai ai gruppi
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {stats.questions.map((question) => {
                      const openGroup = question.group_id
                        ? () => navigate(`/group/${question.group_id}`)
                        : undefined
                      return (
                        <li key={question.id}>
                          <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {question.is_spicy && (
                                <span className="flex items-center gap-1 rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-300">
                                  <Flame className="h-3 w-3" aria-hidden="true" />
                                  Spicy
                                </span>
                              )}
                              <span className="truncate rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                                {question.group_name}
                              </span>
                              <span className="ml-auto shrink-0 text-[10px] text-zinc-500">
                                {formatDate(question.created_at)}
                              </span>
                            </div>
                            <h3 className="mt-2 text-sm font-semibold leading-snug text-zinc-100">
                              {question.text}
                            </h3>
                            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-400">
                              <span className="flex items-center gap-1">
                                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                                {question.answer_count}{' '}
                                {question.answer_count === 1 ? 'risposta' : 'risposte'}
                              </span>
                              <span aria-hidden="true" className="text-zinc-600">
                                •
                              </span>
                              <span className="flex items-center gap-1">
                                <span aria-hidden="true">🔥</span>
                                {question.reaction_count}{' '}
                                {question.reaction_count === 1 ? 'reazione' : 'reazioni'}
                              </span>
                              <span aria-hidden="true" className="text-zinc-600">
                                •
                              </span>
                              <span>Engagement {question.engagement}</span>
                            </div>
                            {openGroup && (
                              <button
                                type="button"
                                onClick={openGroup}
                                className="mt-3 flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.995]"
                              >
                                Apri la stanza
                                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>

        <p className="mt-6 text-center text-xs text-zinc-600">
          Spicy Ask · Il tuo profilo
        </p>
      </div>
    </main>
  )
}
