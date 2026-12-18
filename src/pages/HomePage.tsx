import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronRight,
  Flame,
  KeyRound,
  LoaderCircle,
  LogOut,
  Plus,
  RefreshCw,
  UserRound,
  Users,
} from 'lucide-react'
import { CreateGroupModal } from '../components/CreateGroupModal'
import { JoinGroupModal } from '../components/JoinGroupModal'
import { MemberAvatar } from '../components/MemberAvatar'
import { useAuth } from '../hooks/useAuth'
import { getUserGroups } from '../lib/groups'
import type { Group, GroupWithMembers } from '../types/database'

export function HomePage() {
  const { user, profile, profileLoading, profileError, signOut } = useAuth()
  const navigate = useNavigate()
  const [groups, setGroups] = useState<GroupWithMembers[]>([])
  const [groupsLoading, setGroupsLoading] = useState(true)
  const [groupsError, setGroupsError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)

  const userId = user?.id

  const loadGroups = useCallback(async () => {
    if (!userId) {
      setGroups([])
      setGroupsLoading(false)
      return
    }

    setGroupsLoading(true)
    setGroupsError(null)
    try {
      const data = await getUserGroups(userId)
      setGroups(data)
    } catch (error) {
      setGroupsError(error instanceof Error ? error.message : 'Impossibile caricare i tuoi gruppi.')
    } finally {
      setGroupsLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void loadGroups()
  }, [loadGroups])

  const handleCreated = () => {
    void loadGroups()
  }

  const handleJoined = (group: Group) => {
    navigate(`/group/${group.id}`)
  }

  return (
    <main className="safe-top safe-bottom min-h-dvh bg-zinc-950 px-4 py-6 text-zinc-100">
      <div className="mx-auto max-w-md">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt=""
                referrerPolicy="no-referrer"
                className="h-11 w-11 shrink-0 rounded-full border border-zinc-700 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-400">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {profile?.display_name ?? user?.email ?? 'Utente'}
              </p>
              <p className="truncate text-xs text-zinc-400">
                {profileLoading ? 'Sincronizzazione profilo…' : profile?.email ?? user?.email}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label="Apri il tuo profilo"
              title="Profilo e statistiche"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              <UserRound className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Esci
            </button>
          </div>
        </header>

        <section className="mb-5 rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-orange-950/30 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-5 w-5 text-orange-400" aria-hidden="true" />
            <h1 className="text-lg font-bold text-white">I tuoi gruppi privati</h1>
          </div>
          <p className="mb-4 text-sm text-zinc-400">
            Crea una stanza e condividi il codice, oppure entra in quella di un amico.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-3 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110 active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Crea gruppo
            </button>
            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-3 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-800 active:scale-[0.99]"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Entra con codice
            </button>
          </div>
        </section>

        {profileError && (
          <div className="mb-4 rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300">
            Profilo non sincronizzato: {profileError}
          </div>
        )}

        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-300">
            Gruppi <span className="text-zinc-500">({groups.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => void loadGroups()}
            disabled={groupsLoading}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${groupsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Aggiorna
          </button>
        </div>

        {groupsLoading && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            Caricamento gruppi…
          </div>
        )}

        {!groupsLoading && groupsError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-800/60 bg-rose-950/40 p-4 text-sm text-rose-300"
          >
            <p>{groupsError}</p>
            <button
              type="button"
              onClick={() => void loadGroups()}
              className="mt-3 rounded-lg border border-rose-700/60 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/40"
            >
              Riprova
            </button>
          </div>
        )}

        {!groupsLoading && !groupsError && groups.length === 0 && (
          <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/30 p-8 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800 text-zinc-500">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-200">Nessun gruppo ancora</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Crea il tuo primo gruppo oppure inserisci un codice invito per entrare in una stanza
              esistente.
            </p>
          </div>
        )}

        {!groupsLoading && !groupsError && groups.length > 0 && (
          <ul className="space-y-3">
            {groups.map((group) => {
              const visibleMembers = group.members.slice(0, 4)
              const hiddenMembers = group.member_count - visibleMembers.length

              return (
                <li key={group.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/group/${group.id}`)}
                    className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-left transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.995]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-base font-semibold text-white">
                            {group.name}
                          </h3>
                          {group.created_by === user?.id && (
                            <span className="shrink-0 rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-300">
                              Creatore
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {group.member_count} {group.member_count === 1 ? 'membro' : 'membri'}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg border border-orange-500/30 bg-orange-950/30 px-2 py-1 font-mono text-[11px] font-semibold tracking-wider text-orange-300">
                        {group.invite_code}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex items-center">
                        <div className="flex -space-x-2">
                          {visibleMembers.map((member) => (
                            <MemberAvatar
                              key={member.id}
                              name={member.profile?.display_name}
                              avatarUrl={member.profile?.avatar_url}
                              title={member.profile?.display_name ?? 'Membro'}
                            />
                          ))}
                        </div>
                        {hiddenMembers > 0 && (
                          <span className="ml-2 text-xs text-zinc-500">+{hiddenMembers}</span>
                        )}
                        {group.member_count === 0 && (
                          <span className="text-xs text-zinc-500">Nessun membro</span>
                        )}
                      </div>
                      <span className="flex items-center gap-1 text-xs font-medium text-zinc-400">
                        Apri stanza
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <p className="mt-6 text-center text-xs text-zinc-600">
          Spicy Ask · Solo i tuoi gruppi privati
        </p>
      </div>

      {createOpen && (
        <CreateGroupModal
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
          onOpenGroup={(group) => {
            setCreateOpen(false)
            navigate(`/group/${group.id}`)
          }}
        />
      )}
      {joinOpen && (
        <JoinGroupModal onClose={() => setJoinOpen(false)} onJoined={handleJoined} />
      )}
    </main>
  )
}
