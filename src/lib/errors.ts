export type ApiError = {
  message?: string
  code?: string
}

type MessageOptions = {
  /** Override import.meta.env.DEV — used by tests to assert production copy. */
  dev?: boolean
}

export function toUserMessage(error: ApiError | null | undefined, options?: MessageOptions): string {
  const isDev = options?.dev ?? import.meta.env.DEV
  const message = error?.message?.trim() || 'Okänt fel från databasen.'
  const code = error?.code ?? ''
  if (code === 'PGRST204' || /could not find the '.+' column/i.test(message)) {
    return isDev
      ? 'Data API har inte läst in de nya kolumnerna ännu. Öppna Data API i Neon och välj Refresh schema cache.'
      : 'Data kunde inte läsas just nu. Försök igen om en stund.'
  }
  if (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    /does not exist/i.test(message) ||
    /could not find the function/i.test(message) ||
    /schema cache/i.test(message)
  ) {
    return isDev
      ? 'Databasen saknar GoalBoards tabeller eller funktioner. Kör migreringarna och uppdatera schemacachen i Neon.'
      : 'Tjänsten är inte klar ännu. Försök igen senare.'
  }
  if (code === '42501' || /permission denied/i.test(message) || /row-level security/i.test(message)) {
    return isDev
      ? 'Åtkomst nekades. Kontrollera att ditt användar-ID finns i allowed_users.'
      : 'Åtkomst nekades.'
  }
  if (code === 'PGRST301' || /jwt/i.test(message)) {
    return 'Sessionen är inte längre giltig. Logga in igen.'
  }
  if (/target_date/i.test(message) || /goals_check/i.test(message)) {
    return 'Måldatum kan inte ligga före startdatum.'
  }
  return isDev ? message : 'Något gick fel. Försök igen.'
}

export function authErrorMessage(message: string, options?: MessageOptions): string {
  const isDev = options?.dev ?? import.meta.env.DEV
  const lower = message.toLowerCase()
  if (lower.includes('origin')) {
    return isDev
      ? 'Den här adressen är inte betrodd av Neon Auth. Lägg till ursprunget under Auth → Domains.'
      : 'Inloggning från den här adressen är inte tillåten.'
  }
  if (lower.includes('invalid') || lower.includes('password') || lower.includes('credential') || lower.includes('user not found')) {
    return 'Fel e-postadress eller lösenord.'
  }
  if (lower.includes('too many') || lower.includes('rate')) {
    return 'För många försök. Vänta en stund och prova igen.'
  }
  return 'Inloggningen misslyckades. Kontrollera uppgifterna och försök igen.'
}
