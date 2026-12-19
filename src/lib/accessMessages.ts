export type DeniedAccessCopy = {
  title: string
  body: string
  sql: string | null
}

export function deniedAccessCopy(userId: string, isDev = import.meta.env.DEV): DeniedAccessCopy {
  if (isDev) {
    return {
      title: 'Kontot är inte godkänt',
      body: 'Du är inloggad, men det här användar-ID:t saknar åtkomst. Lägg in det lokalt och ladda om.',
      sql: `INSERT INTO public.allowed_users (user_id, label)\nVALUES ('${userId}', 'owner')\nON CONFLICT (user_id) DO NOTHING;`,
    }
  }
  return {
    title: 'Åtkomst saknas',
    body: 'Det här kontot har inte åtkomst till GoalBoard.',
    sql: null,
  }
}

export function unauthenticatedAccessCopy() {
  return {
    title: 'Sessionen kunde inte verifieras',
    body: 'Försök igen, eller logga in på nytt om problemet kvarstår.',
  }
}
