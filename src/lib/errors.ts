export type ApiError = {
  message?: string
  code?: string
}

/** Production-facing copy — free of Neon / table internals for tests and dist. */
export const productionErrorMessages = {
  missingColumn: 'Data kunde inte läsas just nu. Försök igen om en stund.',
  missingSchema: 'Tjänsten är inte klar ännu. Försök igen senare.',
  permissionDenied: 'Åtkomst nekades.',
  invalidSession: 'Sessionen är inte längre giltig. Logga in igen.',
  dateOrder: 'Måldatum kan inte ligga före startdatum.',
  generic: 'Något gick fel. Försök igen.',
  unknownDatabase: 'Okänt fel från databasen.',
  authOrigin: 'Inloggning från den här adressen är inte tillåten.',
  authCredentials: 'Fel e-postadress eller lösenord.',
  authRateLimit: 'För många försök. Vänta en stund och prova igen.',
  authGeneric: 'Inloggningen misslyckades. Kontrollera uppgifterna och försök igen.',
} as const

export function toUserMessage(error: ApiError | null | undefined): string {
  const message = error?.message?.trim() || productionErrorMessages.unknownDatabase
  const code = error?.code ?? ''
  if (code === 'PGRST204' || /could not find the '.+' column/i.test(message)) {
    if (import.meta.env.DEV) {
      return 'Data API har inte läst in de nya kolumnerna ännu. Öppna Data API i Neon och välj Refresh schema cache.'
    }
    return productionErrorMessages.missingColumn
  }
  if (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    /does not exist/i.test(message) ||
    /could not find the function/i.test(message) ||
    /schema cache/i.test(message)
  ) {
    if (import.meta.env.DEV) {
      return 'Databasen saknar GoalBoards tabeller eller funktioner. Kör migreringarna och uppdatera schemacachen i Neon.'
    }
    return productionErrorMessages.missingSchema
  }
  if (code === '42501' || /permission denied/i.test(message) || /row-level security/i.test(message)) {
    if (import.meta.env.DEV) {
      return 'Åtkomst nekades. Kontrollera att ditt användar-ID finns i allowed_users.'
    }
    return productionErrorMessages.permissionDenied
  }
  if (code === 'PGRST301' || /jwt/i.test(message)) {
    return productionErrorMessages.invalidSession
  }
  if (/target_date/i.test(message) || /goals_check/i.test(message)) {
    return productionErrorMessages.dateOrder
  }
  if (import.meta.env.DEV) {
    return message
  }
  return productionErrorMessages.generic
}

export function authErrorMessage(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('origin')) {
    if (import.meta.env.DEV) {
      return 'Den här adressen är inte betrodd av Neon Auth. Lägg till ursprunget under Auth → Domains.'
    }
    return productionErrorMessages.authOrigin
  }
  if (lower.includes('invalid') || lower.includes('password') || lower.includes('credential') || lower.includes('user not found')) {
    return productionErrorMessages.authCredentials
  }
  if (lower.includes('too many') || lower.includes('rate')) {
    return productionErrorMessages.authRateLimit
  }
  return productionErrorMessages.authGeneric
}
