const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const longDateFormatter = new Intl.DateTimeFormat('sv-SE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

export function formatDate(value: string | null): string {
  if (!value) return 'Inget datum'
  const date = parseDate(value)
  if (Number.isNaN(date.getTime())) return value
  return dateFormatter.format(date)
}

export function formatLongDate(value: Date): string {
  const formatted = longDateFormatter.format(value)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

/** Tolka `YYYY-MM-DD` som lokalt kalenderdatum (inte UTC-midnatt). */
export function parseDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T00:00:00`)
  return new Date(value)
}
