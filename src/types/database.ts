import type { Profile } from './profile'

export type { Profile }

/**
 * Gruppo privato accessibile tramite codice invito.
 * Tabella: public.groups
 */
export interface Group {
  id: string
  name: string
  invite_code: string
  created_by: string
  top_author_user_id: string | null
  created_at: string
}

/**
 * Appartenenza di un utente a un gruppo.
 * Tabella: public.group_members
 */
export interface GroupMember {
  id: string
  group_id: string
  user_id: string
  joined_at: string
}

/** Membership arricchita con il profilo pubblico del membro. */
export interface GroupMemberWithProfile extends GroupMember {
  profile: Profile | null
}

/** Gruppo con l'elenco completo dei membri (usato da Home e GroupRoomPage). */
export interface GroupWithMembers extends Group {
  members: GroupMemberWithProfile[]
  member_count: number
}

/**
 * Domanda del feed (custom del gruppo oppure ufficiale dal database).
 * Tabella: public.questions
 */
export interface Question {
  id: string
  group_id: string | null
  author_id: string | null
  text: string
  is_spicy: boolean
  is_custom: boolean
  created_at: string
}

/**
 * Reazioni a una risposta: mappa emoji -> elenco di `user_id` che hanno reagito.
 * Ogni utente può comparire al massimo una volta per emoji.
 */
export type AnswerReactions = Record<string, string[]>

/**
 * Risposta di un membro a una domanda.
 * Tabella: public.answers
 */
export interface Answer {
  id: string
  question_id: string
  group_id: string
  user_id: string
  text: string
  reactions: AnswerReactions
  created_at: string
}

/** Risposta arricchita con il profilo pubblico dell'autore. */
export interface AnswerWithProfile extends Answer {
  profile: Profile | null
}

/**
 * Domanda del feed con autore e risposte del gruppo attivo.
 * Usata da `fetchHybridFeed` e da `QuestionCard`.
 */
export interface FeedQuestion extends Question {
  author: Profile | null
  answers: AnswerWithProfile[]
}

/**
 * Commento (thread) a una risposta.
 * Tabella: public.answer_comments
 */
export interface AnswerComment {
  id: string
  answer_id: string
  user_id: string
  text: string
  created_at: string
}

/** Commento arricchito con il profilo pubblico dell'autore. */
export interface AnswerCommentWithProfile extends AnswerComment {
  profile: Profile | null
}
