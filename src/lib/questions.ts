import { isSupabaseConfigured, supabase } from './supabase'
import { normalizeReactions } from './interactions'
import type {
  Answer,
  AnswerWithProfile,
  FeedQuestion,
  Profile,
  Question,
} from '../types/database'

export const MAX_QUESTION_LENGTH = 280
export const MAX_ANSWER_LENGTH = 500

interface RawAnswer extends Answer {
  profile?: Profile | Profile[] | null
}

interface RawQuestion extends Question {
  author?: Profile | Profile[] | null
}

function requireSupabase(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase non configurato: imposta VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY in .env')
  }
}

function firstProfile(value: Profile | Profile[] | null | undefined): Profile | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function messageFromError(error: { message: string; code?: string }, fallback: string): string {
  if (error.code === '23505') {
    return 'Hai già risposto a questa domanda.'
  }
  if (error.code === '42501' || /row-level security/i.test(error.message)) {
    return 'Non fai parte di questo gruppo oppure non hai i permessi per questa operazione.'
  }
  if (/jwt|not authenticated|session/i.test(error.message)) {
    return 'Sessione scaduta: accedi di nuovo.'
  }
  return error.message || fallback
}

function normalizeAnswer(raw: RawAnswer): AnswerWithProfile {
  return {
    id: raw.id,
    question_id: raw.question_id,
    group_id: raw.group_id,
    user_id: raw.user_id,
    text: raw.text,
    reactions: normalizeReactions(raw.reactions),
    created_at: raw.created_at,
    profile: firstProfile(raw.profile),
  }
}

function normalizeQuestion(raw: RawQuestion, answers: AnswerWithProfile[]): FeedQuestion {
  return {
    id: raw.id,
    group_id: raw.group_id,
    author_id: raw.author_id,
    text: raw.text,
    is_spicy: raw.is_spicy,
    is_custom: raw.is_custom,
    created_at: raw.created_at,
    author: firstProfile(raw.author),
    answers,
  }
}

/**
 * Carica il feed ibrido della stanza:
 * 1. domande custom del gruppo, dalla più recente;
 * 2. domande ufficiali (`group_id IS NULL`, `is_custom = false`) in coda.
 *
 * Con `hideSpicy` attivo le domande `is_spicy = true` vengono escluse.
 * Le risposte sono sempre quelle del gruppo attivo.
 */
export async function fetchHybridFeed(
  groupId: string,
  hideSpicy: boolean,
): Promise<FeedQuestion[]> {
  requireSupabase()

  if (!groupId) {
    throw new Error('Gruppo non valido.')
  }

  const customQuery = supabase
    .from('questions')
    .select('*, author:profiles(*)')
    .eq('group_id', groupId)
    .eq('is_custom', true)
    .order('created_at', { ascending: false })

  const officialQuery = supabase
    .from('questions')
    .select('*, author:profiles(*)')
    .eq('is_custom', false)
    .is('group_id', null)
    .order('created_at', { ascending: true })
    .order('text', { ascending: true })

  const [customResult, officialResult] = await Promise.all([
    hideSpicy ? customQuery.eq('is_spicy', false) : customQuery,
    hideSpicy ? officialQuery.eq('is_spicy', false) : officialQuery,
  ])

  if (customResult.error) {
    throw new Error(
      messageFromError(customResult.error, 'Impossibile caricare le domande del gruppo.'),
    )
  }
  if (officialResult.error) {
    throw new Error(
      messageFromError(officialResult.error, 'Impossibile caricare le domande ufficiali.'),
    )
  }

  const questions = [
    ...((customResult.data ?? []) as RawQuestion[]),
    ...((officialResult.data ?? []) as RawQuestion[]),
  ].filter((question) => !hideSpicy || !question.is_spicy)

  if (questions.length === 0) {
    return []
  }

  const questionIds = questions.map((question) => question.id)
  const { data: answerData, error: answersError } = await supabase
    .from('answers')
    .select('*, profile:profiles(*)')
    .eq('group_id', groupId)
    .in('question_id', questionIds)
    .order('created_at', { ascending: true })

  if (answersError) {
    throw new Error(messageFromError(answersError, 'Impossibile caricare le risposte del gruppo.'))
  }

  const answersByQuestion = new Map<string, AnswerWithProfile[]>()
  for (const raw of (answerData ?? []) as RawAnswer[]) {
    const answer = normalizeAnswer(raw)
    const bucket = answersByQuestion.get(answer.question_id)
    if (bucket) {
      bucket.push(answer)
    } else {
      answersByQuestion.set(answer.question_id, [answer])
    }
  }

  return questions.map((question) =>
    normalizeQuestion(question, answersByQuestion.get(question.id) ?? []),
  )
}

/**
 * Crea una domanda custom nel gruppo attivo. Il testo è l'unico contenuto
 * richiesto; `isSpicy` decide il badge 🌶️ e il filtro del feed.
 */
export async function createCustomQuestion(
  groupId: string,
  authorId: string,
  text: string,
  isSpicy: boolean,
): Promise<Question> {
  requireSupabase()

  if (!groupId || !authorId) {
    throw new Error('Sessione o gruppo non valido: ricarica la stanza.')
  }

  const trimmed = text.trim()
  if (!trimmed) {
    throw new Error('Scrivi la domanda prima di inviarla.')
  }
  if (trimmed.length > MAX_QUESTION_LENGTH) {
    throw new Error(`La domanda è troppo lunga (massimo ${MAX_QUESTION_LENGTH} caratteri).`)
  }

  const { data, error } = await supabase
    .from('questions')
    .insert({
      group_id: groupId,
      author_id: authorId,
      text: trimmed,
      is_spicy: isSpicy,
      is_custom: true,
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(messageFromError(error, 'Invio della domanda non riuscito.'))
  }
  if (!data) {
    throw new Error('Invio della domanda non riuscito: nessun dato restituito.')
  }

  return data as Question
}

/**
 * Invia la risposta personale a una domanda. La risposta sblocca quelle
 * degli altri membri del gruppo (meccanica AskUs).
 */
export async function submitAnswer(
  groupId: string,
  questionId: string,
  userId: string,
  text: string,
): Promise<Answer> {
  requireSupabase()

  if (!groupId || !questionId || !userId) {
    throw new Error('Sessione o domanda non valida: ricarica la stanza.')
  }

  const trimmed = text.trim()
  if (!trimmed) {
    throw new Error('Scrivi la tua risposta prima di inviarla.')
  }
  if (trimmed.length > MAX_ANSWER_LENGTH) {
    throw new Error(`La risposta è troppo lunga (massimo ${MAX_ANSWER_LENGTH} caratteri).`)
  }

  const { data, error } = await supabase
    .from('answers')
    .insert({
      question_id: questionId,
      group_id: groupId,
      user_id: userId,
      text: trimmed,
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(messageFromError(error, 'Invio della risposta non riuscito.'))
  }
  if (!data) {
    throw new Error('Invio della risposta non riuscito: nessun dato restituito.')
  }

  return data as Answer
}
