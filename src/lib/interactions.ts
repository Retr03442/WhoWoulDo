import { isSupabaseConfigured, supabase } from './supabase'
import type {
  Answer,
  AnswerComment,
  AnswerCommentWithProfile,
  AnswerReactions,
  Profile,
  Question,
} from '../types/database'

export const QUICK_REACTIONS = ['🔥', '😂', '👀', '💀'] as const
export const MAX_COMMENT_LENGTH = 300

interface RawAnswerComment extends AnswerComment {
  profile?: Profile | Profile[] | null
}

interface RawAnswerReactions {
  id: string
  question_id: string
  group_id: string
  user_id: string
  text: string
  reactions?: unknown
  created_at: string
}

interface RawUserQuestion {
  id: string
  text: string
  is_spicy: boolean
  group_id: string | null
  created_at: string
  group?: { name: string } | { name: string }[] | null
}

export interface UserQuestionStat {
  id: string
  text: string
  is_spicy: boolean
  group_id: string | null
  group_name: string
  created_at: string
  answer_count: number
  reaction_count: number
  engagement: number
}

export interface UserProfileStats {
  questions: UserQuestionStat[]
  totalQuestions: number
  totalAnswersReceived: number
  totalReactionsReceived: number
  totalEngagement: number
}

function requireSupabase(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase non configurato: imposta VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY in .env')
  }
}

function messageFromError(error: { message: string; code?: string }, fallback: string): string {
  if (error.code === '42501' || /row-level security/i.test(error.message)) {
    return 'Non fai parte di questo gruppo oppure non hai i permessi per questa operazione.'
  }
  if (/jwt|not authenticated|session/i.test(error.message)) {
    return 'Sessione scaduta: accedi di nuovo.'
  }
  return error.message || fallback
}

function firstProfile(value: Profile | Profile[] | null | undefined): Profile | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function firstGroupName(
  value: { name: string } | { name: string }[] | null | undefined,
): string | null {
  if (Array.isArray(value)) return value[0]?.name ?? null
  return value?.name ?? null
}

/**
 * Normalizza il jsonb `reactions` in `Record<emoji, user_id[]>`.
 * Scarta valori non validi/legacy e deduplica gli utenti per emoji.
 */
export function normalizeReactions(raw: unknown): AnswerReactions {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}

  const normalized: AnswerReactions = {}
  for (const [emoji, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!emoji || !Array.isArray(value)) continue
    const users = Array.from(
      new Set(value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)),
    )
    if (users.length > 0) normalized[emoji] = users
  }
  return normalized
}

/** Numero totale di reazioni (tutte le emoji) su una risposta. */
export function countReactions(reactions: AnswerReactions | unknown): number {
  const normalized = normalizeReactions(reactions)
  return Object.values(normalized).reduce((total, users) => total + users.length, 0)
}

/** True se `userId` ha già reagito con `emoji` alla risposta. */
export function hasUserReacted(
  reactions: AnswerReactions | unknown,
  emoji: string,
  userId: string,
): boolean {
  return normalizeReactions(reactions)[emoji]?.includes(userId) ?? false
}

/**
 * Aggiunge o rimuove la reazione `emoji` di `userId` sulla risposta.
 * Il jsonb viene riscritto come `Record<emoji, user_id[]>`: un utente non può
 * comparire due volte nella stessa emoji, nemmeno se il dato di partenza era sporco.
 */
export async function toggleReaction(
  answerId: string,
  userId: string,
  emoji: string,
): Promise<AnswerReactions> {
  requireSupabase()

  if (!answerId || !userId) {
    throw new Error('Sessione o risposta non valida: ricarica la stanza.')
  }

  const normalizedEmoji = emoji.trim()
  if (!normalizedEmoji) {
    throw new Error('Reazione non valida.')
  }

  const { data: current, error: selectError } = await supabase
    .from('answers')
    .select('reactions')
    .eq('id', answerId)
    .maybeSingle()

  if (selectError) {
    throw new Error(messageFromError(selectError, 'Impossibile leggere le reazioni della risposta.'))
  }
  if (!current) {
    throw new Error('Risposta non trovata oppure non appartiene ai tuoi gruppi.')
  }

  const reactions = normalizeReactions((current as { reactions?: unknown }).reactions)
  const existing = reactions[normalizedEmoji] ?? []
  const alreadyReacted = existing.includes(userId)
  const nextUsers = alreadyReacted
    ? existing.filter((id) => id !== userId)
    : Array.from(new Set([...existing, userId]))

  const nextReactions: AnswerReactions = { ...reactions }
  if (nextUsers.length > 0) {
    nextReactions[normalizedEmoji] = nextUsers
  } else {
    delete nextReactions[normalizedEmoji]
  }

  const { data, error } = await supabase
    .from('answers')
    .update({ reactions: nextReactions })
    .eq('id', answerId)
    .select('reactions')
    .single()

  if (error) {
    throw new Error(messageFromError(error, 'Reazione non salvata. Riprova.'))
  }
  if (!data) {
    throw new Error('Reazione non salvata: nessun dato restituito.')
  }

  return normalizeReactions((data as { reactions?: unknown }).reactions)
}

/** Carica i commenti (thread) di una risposta in ordine cronologico. */
export async function fetchAnswerComments(answerId: string): Promise<AnswerCommentWithProfile[]> {
  requireSupabase()

  if (!answerId) {
    throw new Error('Risposta non valida.')
  }

  const { data, error } = await supabase
    .from('answer_comments')
    .select('*, profile:profiles(*)')
    .eq('answer_id', answerId)
    .order('created_at', { ascending: true })

  if (error) {
    throw new Error(messageFromError(error, 'Impossibile caricare i commenti della risposta.'))
  }

  return ((data ?? []) as RawAnswerComment[]).map((raw) => ({
    id: raw.id,
    answer_id: raw.answer_id,
    user_id: raw.user_id,
    text: raw.text,
    created_at: raw.created_at,
    profile: firstProfile(raw.profile),
  }))
}

/** Aggiunge un commento al thread di una risposta. */
export async function addAnswerComment(
  answerId: string,
  userId: string,
  text: string,
): Promise<AnswerCommentWithProfile> {
  requireSupabase()

  if (!answerId || !userId) {
    throw new Error('Sessione o risposta non valida: ricarica la stanza.')
  }

  const trimmed = text.trim()
  if (!trimmed) {
    throw new Error('Scrivi un commento prima di inviarlo.')
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw new Error(`Il commento è troppo lungo (massimo ${MAX_COMMENT_LENGTH} caratteri).`)
  }

  const { data, error } = await supabase
    .from('answer_comments')
    .insert({ answer_id: answerId, user_id: userId, text: trimmed })
    .select('*, profile:profiles(*)')
    .single()

  if (error) {
    throw new Error(messageFromError(error, 'Invio del commento non riuscito.'))
  }
  if (!data) {
    throw new Error('Invio del commento non riuscito: nessun dato restituito.')
  }

  const raw = data as RawAnswerComment
  return {
    id: raw.id,
    answer_id: raw.answer_id,
    user_id: raw.user_id,
    text: raw.text,
    created_at: raw.created_at,
    profile: firstProfile(raw.profile),
  }
}

/** Statistiche di engagement di una singola risposta. */
export function computeQuestionEngagement(answers: Answer[]): {
  answerCount: number
  reactionCount: number
  engagement: number
} {
  const reactionCount = answers.reduce((total, answer) => total + countReactions(answer.reactions), 0)
  return {
    answerCount: answers.length,
    reactionCount,
    engagement: answers.length + reactionCount,
  }
}

/**
 * Somma l'engagement delle domande custom per `author_id`:
 * engagement = risposte ricevute + reazioni totali sulle risposte della domanda.
 */
export function computeAuthorEngagement(
  questions: Question[],
  answers: Answer[],
): Map<string, number> {
  const answersByQuestion = new Map<string, Answer[]>()
  for (const answer of answers) {
    const bucket = answersByQuestion.get(answer.question_id)
    if (bucket) {
      bucket.push(answer)
    } else {
      answersByQuestion.set(answer.question_id, [answer])
    }
  }

  const scores = new Map<string, number>()
  for (const question of questions) {
    if (!question.is_custom || !question.author_id) continue
    const questionAnswers = answersByQuestion.get(question.id) ?? []
    const { engagement } = computeQuestionEngagement(questionAnswers)
    scores.set(question.author_id, (scores.get(question.author_id) ?? 0) + engagement)
  }
  return scores
}

/**
 * Restituisce l'`author_id` del membro con engagement più alto (> 0) sulle
 * proprie domande custom del gruppo, oppure `null` se nessuno ha engagement.
 */
export function computeGroupTopAuthor(questions: Question[], answers: Answer[]): string | null {
  const scores = computeAuthorEngagement(questions, answers)
  let topAuthorId: string | null = null
  let topScore = 0

  for (const [authorId, score] of scores) {
    if (score > topScore) {
      topAuthorId = authorId
      topScore = score
    }
  }

  return topScore > 0 ? topAuthorId : null
}

/**
 * Recupera tutte le domande custom e le risposte del gruppo per calcolare
 * l'Autore Top indipendentemente dal filtro Spicy attivo nella UI.
 */
export async function fetchGroupTopAuthor(groupId: string): Promise<string | null> {
  requireSupabase()

  if (!groupId) return null

  const [questionsResult, answersResult] = await Promise.all([
    supabase
      .from('questions')
      .select('*')
      .eq('group_id', groupId)
      .eq('is_custom', true),
    supabase.from('answers').select('*').eq('group_id', groupId),
  ])

  if (questionsResult.error) {
    throw new Error(
      messageFromError(questionsResult.error, 'Impossibile calcolare l\'Autore Top del gruppo.'),
    )
  }
  if (answersResult.error) {
    throw new Error(
      messageFromError(answersResult.error, 'Impossibile calcolare l\'Autore Top del gruppo.'),
    )
  }

  const questions = (questionsResult.data ?? []) as Question[]
  const answers = ((answersResult.data ?? []) as RawAnswerReactions[]).map((raw) => ({
    ...raw,
    reactions: normalizeReactions(raw.reactions),
  })) as Answer[]

  return computeGroupTopAuthor(questions, answers)
}

/**
 * Statistiche del profilo: domande custom create dall'utente, risposte
 * ricevute sulle sue domande e reazioni accumulate sulle risposte ricevute.
 */
export async function fetchUserProfileStats(userId: string): Promise<UserProfileStats> {
  requireSupabase()

  const empty: UserProfileStats = {
    questions: [],
    totalQuestions: 0,
    totalAnswersReceived: 0,
    totalReactionsReceived: 0,
    totalEngagement: 0,
  }
  if (!userId) return empty

  const { data: questionData, error: questionsError } = await supabase
    .from('questions')
    .select('id, text, is_spicy, group_id, created_at, group:groups(name)')
    .eq('author_id', userId)
    .eq('is_custom', true)
    .order('created_at', { ascending: false })

  if (questionsError) {
    throw new Error(messageFromError(questionsError, 'Impossibile caricare le tue domande.'))
  }

  const rawQuestions = (questionData ?? []) as RawUserQuestion[]
  if (rawQuestions.length === 0) return empty

  const questionIds = rawQuestions.map((question) => question.id)
  const { data: answerData, error: answersError } = await supabase
    .from('answers')
    .select('question_id, reactions')
    .in('question_id', questionIds)

  if (answersError) {
    throw new Error(
      messageFromError(answersError, 'Impossibile caricare le statistiche delle tue domande.'),
    )
  }

  const answersByQuestion = new Map<string, Array<{ reactions: AnswerReactions }>>()
  for (const raw of (answerData ?? []) as Array<{ question_id: string; reactions?: unknown }>) {
    const bucket = answersByQuestion.get(raw.question_id)
    const entry = { reactions: normalizeReactions(raw.reactions) }
    if (bucket) {
      bucket.push(entry)
    } else {
      answersByQuestion.set(raw.question_id, [entry])
    }
  }

  let totalAnswersReceived = 0
  let totalReactionsReceived = 0
  let totalEngagement = 0

  const questions: UserQuestionStat[] = rawQuestions.map((raw) => {
    const answerEntries = answersByQuestion.get(raw.id) ?? []
    const answerCount = answerEntries.length
    const reactionCount = answerEntries.reduce(
      (total, entry) => total + countReactions(entry.reactions),
      0,
    )
    const engagement = answerCount + reactionCount

    totalAnswersReceived += answerCount
    totalReactionsReceived += reactionCount
    totalEngagement += engagement

    return {
      id: raw.id,
      text: raw.text,
      is_spicy: raw.is_spicy,
      group_id: raw.group_id,
      group_name: firstGroupName(raw.group) ?? 'Gruppo privato',
      created_at: raw.created_at,
      answer_count: answerCount,
      reaction_count: reactionCount,
      engagement,
    }
  })

  return {
    questions,
    totalQuestions: questions.length,
    totalAnswersReceived,
    totalReactionsReceived,
    totalEngagement,
  }
}
