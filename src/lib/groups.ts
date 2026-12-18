import { isSupabaseConfigured, supabase } from './supabase'
import type {
  Group,
  GroupMember,
  GroupMemberWithProfile,
  GroupWithMembers,
  Profile,
} from '../types/database'

const INVITE_PREFIX = 'SPICY'
const INVITE_DIGITS = 4
const INVITE_PATTERN = /^SPICY-\d{4}$/
const MAX_CREATE_ATTEMPTS = 5

interface RawGroupMember extends GroupMember {
  profile?: Profile | Profile[] | null
}

interface RawGroup extends Group {
  members?: RawGroupMember[] | null
}

function requireSupabase(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase non configurato: imposta VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY in .env')
  }
}

function messageFromError(error: { message: string; code?: string }, fallback: string): string {
  if (error.code === '23505') {
    return 'Questo codice invito è già in uso. Riprova.'
  }
  if (error.code === '42501' || /row-level security/i.test(error.message)) {
    return 'Permessi insufficienti per questa operazione. Verifica di essere membro del gruppo.'
  }
  if (/jwt|not authenticated|session/i.test(error.message)) {
    return 'Sessione scaduta: accedi di nuovo.'
  }
  return error.message || fallback
}

/**
 * Genera un codice invito nel formato `SPICY-4829`.
 * Usa `crypto.getRandomValues` quando disponibile per evitare collisioni prevedibili.
 */
export function generateInviteCode(): string {
  const random = new Uint32Array(1)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(random)
  } else {
    random[0] = Math.floor(Math.random() * 0xffffffff)
  }
  const digits = String(random[0] % 10 ** INVITE_DIGITS).padStart(INVITE_DIGITS, '0')
  return `${INVITE_PREFIX}-${digits}`
}

/**
 * Normalizza il codice inserito dall'utente: accetta `spicy-4829`, `SPICY4829`,
 * `4829` e spazi extra, restituendo sempre `SPICY-4829`.
 */
export function normalizeInviteCode(input: string): string {
  const compact = input.trim().toUpperCase().replace(/[\s-]+/g, '')
  if (!compact) return ''

  if (/^\d{1,4}$/.test(compact)) {
    return `${INVITE_PREFIX}-${compact.padStart(INVITE_DIGITS, '0')}`
  }
  if (compact.startsWith(INVITE_PREFIX) && /^\d{1,4}$/.test(compact.slice(INVITE_PREFIX.length))) {
    const digits = compact.slice(INVITE_PREFIX.length)
    return `${INVITE_PREFIX}-${digits.padStart(INVITE_DIGITS, '0')}`
  }
  return compact
}

/** True se il codice ha il formato atteso `SPICY-XXXX`. */
export function isValidInviteCode(code: string): boolean {
  return INVITE_PATTERN.test(code)
}

function normalizeMember(raw: RawGroupMember): GroupMemberWithProfile {
  const profile = Array.isArray(raw.profile) ? raw.profile[0] ?? null : raw.profile ?? null
  return {
    id: raw.id,
    group_id: raw.group_id,
    user_id: raw.user_id,
    joined_at: raw.joined_at,
    profile,
  }
}

function normalizeGroup(raw: RawGroup): GroupWithMembers {
  const members = (raw.members ?? [])
    .map(normalizeMember)
    .sort((a, b) => a.joined_at.localeCompare(b.joined_at))

  return {
    id: raw.id,
    name: raw.name,
    invite_code: raw.invite_code,
    created_by: raw.created_by,
    top_author_user_id: raw.top_author_user_id ?? null,
    created_at: raw.created_at,
    members,
    member_count: members.length,
  }
}

/**
 * Crea un gruppo, genera un codice invito univoco (con retry sulle collisioni)
 * e iscrive subito il creatore come primo membro.
 */
export async function createGroup(name: string, userId: string): Promise<Group> {
  requireSupabase()

  const trimmedName = name.trim()
  if (!trimmedName) {
    throw new Error('Inserisci un nome per il gruppo.')
  }
  if (trimmedName.length > 60) {
    throw new Error('Il nome del gruppo è troppo lungo (massimo 60 caratteri).')
  }

  let lastError: string | null = null

  for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt += 1) {
    const inviteCode = generateInviteCode()
    const { data, error } = await supabase
      .from('groups')
      .insert({
        name: trimmedName,
        invite_code: inviteCode,
        created_by: userId,
      })
      .select('*')
      .single()

    if (error) {
      const isCollision = error.code === '23505' || /invite_code|duplicate/i.test(error.message)
      if (isCollision) {
        lastError = error.message
        continue
      }
      throw new Error(messageFromError(error, 'Creazione del gruppo non riuscita.'))
    }

    if (!data) {
      throw new Error('Creazione del gruppo non riuscita: nessun dato restituito.')
    }

    const group = data as Group
    const { error: memberError } = await supabase.from('group_members').upsert(
      { group_id: group.id, user_id: userId },
      { onConflict: 'group_id,user_id', ignoreDuplicates: true },
    )

    if (memberError) {
      throw new Error(
        `Gruppo creato ma ingresso non riuscito (${messageFromError(
          memberError,
          memberError.message,
        )}). Codice invito: ${group.invite_code}.`,
      )
    }

    return group
  }

  throw new Error(
    lastError
      ? 'Impossibile generare un codice invito libero. Riprova tra poco.'
      : 'Creazione del gruppo non riuscita. Riprova.',
  )
}

/**
 * Recupera tutti i gruppi a cui appartiene l'utente, con i relativi membri
 * e i profili pubblici (nome/avatar).
 */
export async function getUserGroups(userId: string): Promise<GroupWithMembers[]> {
  requireSupabase()

  const { data: memberships, error: membershipError } = await supabase
    .from('group_members')
    .select('group_id')
    .eq('user_id', userId)

  if (membershipError) {
    throw new Error(messageFromError(membershipError, 'Impossibile caricare i tuoi gruppi.'))
  }

  const groupIds = [...new Set(((memberships ?? []) as Array<{ group_id: string }>).map((m) => m.group_id))]
  if (groupIds.length === 0) return []

  const { data, error } = await supabase
    .from('groups')
    .select('*, members:group_members(*, profile:profiles(*))')
    .in('id', groupIds)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(messageFromError(error, 'Impossibile caricare i tuoi gruppi.'))
  }

  return ((data ?? []) as RawGroup[]).map(normalizeGroup)
}

/** Recupera un gruppo con i suoi membri per id (senza controllo di appartenenza). */
export async function getGroupById(groupId: string): Promise<GroupWithMembers | null> {
  requireSupabase()

  const { data, error } = await supabase
    .from('groups')
    .select('*, members:group_members(*, profile:profiles(*))')
    .eq('id', groupId)
    .maybeSingle()

  if (error) {
    throw new Error(messageFromError(error, 'Impossibile caricare il gruppo.'))
  }
  if (!data) return null

  return normalizeGroup(data as RawGroup)
}

/**
 * Recupera un gruppo solo se l'utente ne è membro.
 * Restituisce `null` quando il gruppo non esiste o l'utente non vi appartiene.
 */
export async function getGroupForUser(
  groupId: string,
  userId: string,
): Promise<GroupWithMembers | null> {
  requireSupabase()

  const { data: membership, error } = await supabase
    .from('group_members')
    .select('id')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    throw new Error(messageFromError(error, 'Impossibile verificare l\'appartenenza al gruppo.'))
  }
  if (!membership) return null

  return getGroupById(groupId)
}

/**
 * Entra in un gruppo tramite codice invito (case-insensitive).
 * Se l'utente è già membro l'operazione è idempotente.
 */
export async function joinGroupByCode(rawCode: string, userId: string): Promise<Group> {
  requireSupabase()

  const code = normalizeInviteCode(rawCode)
  if (!code) {
    throw new Error('Inserisci il codice invito del gruppo.')
  }
  if (!isValidInviteCode(code)) {
    throw new Error('Codice non valido. Il formato corretto è SPICY-4829.')
  }

  const { data, error } = await supabase
    .from('groups')
    .select('*')
    .eq('invite_code', code)
    .maybeSingle()

  if (error) {
    throw new Error(messageFromError(error, 'Ricerca del gruppo non riuscita.'))
  }
  if (!data) {
    throw new Error('Nessun gruppo trovato con questo codice. Controlla e riprova.')
  }

  const group = data as Group
  const { error: joinError } = await supabase.from('group_members').upsert(
    { group_id: group.id, user_id: userId },
    { onConflict: 'group_id,user_id', ignoreDuplicates: true },
  )

  if (joinError) {
    throw new Error(messageFromError(joinError, 'Ingresso nel gruppo non riuscito.'))
  }

  return group
}
