export interface Profile {
  id: string
  email: string | null
  display_name: string | null
  avatar_url: string | null
  total_questions_created: number
  total_reactions_received: number
  created_at?: string
  updated_at?: string
}
