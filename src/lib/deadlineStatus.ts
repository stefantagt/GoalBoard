import { formatDate, parseDate } from './dates'

/** Trafikljusstatus för deadline-/förfallodatum. */
export type DeadlineStatus = 'green' | 'yellow' | 'red' | 'done' | 'none'

const MS_PER_DAY = 86_400_000

/** Tolka `YYYY-MM-DD` som lokalt kalenderdatum (inte UTC-midnatt). */
export function parseLocalDate(value: string): Date {
  return parseDate(value)
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Antal hela kalenderdagar från idag till datumet (negativt = passerat). */
export function calendarDaysUntil(date: string, today = new Date()): number | null {
  const target = parseLocalDate(date)
  if (Number.isNaN(target.getTime())) return null
  const start = startOfLocalDay(today)
  const end = startOfLocalDay(target)
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY)
}

/**
 * Deadline-status utifrån datum, slutförd-flagga och dagens datum.
 * Samma gränser för mål (`target_date`) och aktiviteter (`due_date`).
 */
export function getDeadlineStatus(
  date: string | null | undefined,
  completed: boolean,
  today = new Date(),
): DeadlineStatus {
  if (completed) return 'done'
  if (!date) return 'none'
  const days = calendarDaysUntil(date, today)
  if (days === null) return 'none'
  if (days <= 0) return 'red'
  if (days <= 7) return 'yellow'
  return 'green'
}

/** Kort svensk statusetext: "5 dagar kvar", "Idag", "Försenad 3 dagar". */
export function deadlineRelativeLabel(status: DeadlineStatus, days: number | null): string | null {
  if (status === 'none' || status === 'done' || days === null) return null
  if (days < 0) {
    const overdue = Math.abs(days)
    return overdue === 1 ? 'Försenad 1 dag' : `Försenad ${overdue} dagar`
  }
  if (days === 0) return 'Idag'
  if (days === 1) return '1 dag kvar'
  return `${days} dagar kvar`
}

/** Ljus bakgrundston för kort/rad. Tom sträng när ingen ton ska användas. */
export function deadlineSurfaceClass(status: DeadlineStatus): string {
  switch (status) {
    case 'green':
      return 'bg-sage-soft'
    case 'yellow':
      return 'bg-amber-soft'
    case 'red':
      return 'bg-rose-soft'
    case 'done':
      return 'bg-paper-deep'
    case 'none':
      return ''
  }
}

/** Textfärg med WCAG AA-kontrast mot respektive soft-bakgrund. */
export function deadlineTextClass(status: DeadlineStatus): string {
  switch (status) {
    case 'green':
      return 'text-sage-deep'
    case 'yellow':
      return 'text-amber'
    case 'red':
      return 'text-rose'
    case 'done':
    case 'none':
      return 'text-muted'
  }
}

export type DeadlineInfo = {
  status: DeadlineStatus
  days: number | null
  dateLabel: string | null
  relativeLabel: string | null
  surfaceClass: string
  textClass: string
}

/** Samlad info för UI: status, etiketter och Tailwind-klasser. */
export function getDeadlineInfo(
  date: string | null | undefined,
  completed: boolean,
  today = new Date(),
): DeadlineInfo {
  const status = getDeadlineStatus(date, completed, today)
  const days = date ? calendarDaysUntil(date, today) : null
  return {
    status,
    days,
    dateLabel: date ? formatDate(date) : null,
    relativeLabel: deadlineRelativeLabel(status, days),
    surfaceClass: deadlineSurfaceClass(status),
    textClass: deadlineTextClass(status),
  }
}
