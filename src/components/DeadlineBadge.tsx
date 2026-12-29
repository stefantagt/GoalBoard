import { getDeadlineInfo, type DeadlineStatus } from '../lib/deadlineStatus'

type DeadlineBadgeProps = {
  date: string | null | undefined
  completed?: boolean
  /** Visa "Inget datum" när datum saknas. Standard: dölj helt. */
  showEmpty?: boolean
  className?: string
}

/** Datum + relativ status ("5 dagar kvar") med textfärg utifrån trafikljus. */
export function DeadlineBadge({ date, completed = false, showEmpty = false, className = '' }: DeadlineBadgeProps) {
  const info = getDeadlineInfo(date, completed)

  if (info.status === 'none') {
    if (!showEmpty) return null
    return <span className={`text-sm text-muted ${className}`.trim()}>Inget datum</span>
  }

  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm ${info.textClass} ${className}`.trim()}>
      {info.dateLabel ? <span>{info.dateLabel}</span> : null}
      {info.relativeLabel ? <span className="font-medium">{info.relativeLabel}</span> : null}
    </span>
  )
}

/** Bakgrundsklass för kort/rad utifrån deadline-status. */
export function deadlineRowClass(status: DeadlineStatus): string {
  switch (status) {
    case 'green':
      return 'bg-sage-soft/80'
    case 'yellow':
      return 'bg-amber-soft/80'
    case 'red':
      return 'bg-rose-soft/80'
    case 'done':
      return 'bg-paper-deep/70'
    case 'none':
      return ''
  }
}
