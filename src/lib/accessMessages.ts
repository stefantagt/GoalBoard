export type DeniedAccessCopy = {
  title: string
  body: string
  sql: string | null
}

/** Neutral production copy — safe to assert in tests and ship in dist. */
export function productionDeniedAccessCopy(): DeniedAccessCopy {
  return {
    title: 'Åtkomst saknas',
    body: 'Det här kontot har inte åtkomst till GoalBoard.',
    sql: null,
  }
}

export function deniedAccessCopy(userId: string): DeniedAccessCopy {
  // Keep the DEV branch as a direct `import.meta.env.DEV` check so Vite can
  // tree-shake SQL / table names out of the production bundle.
  if (import.meta.env.DEV) {
    return {
      title: 'Kontot är inte godkänt',
      body: 'Du är inloggad, men det här användar-ID:t saknar åtkomst. Lägg in det lokalt och ladda om.',
      sql: `INSERT INTO public.allowed_users (user_id, label)\nVALUES ('${userId}', 'owner')\nON CONFLICT (user_id) DO NOTHING;`,
    }
  }
  return productionDeniedAccessCopy()
}

export function unauthenticatedAccessCopy() {
  return {
    title: 'Sessionen kunde inte verifieras',
    body: 'Försök igen, eller logga in på nytt om problemet kvarstår.',
  }
}
