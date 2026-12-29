import { getDeadlineInfo } from '../lib/deadlineStatus'
import { useToday } from '../lib/useToday'

type DeadlineBadgeProps = {
  date: string | null | undefined
  completed?: boolean
  /** Visa "Inget datum" när datum saknas. Standard: dölj helt. */
  showEmpty?: boolean
  /** Override för tester / synkad "idag" från förälder. */
  today?: Date
  className?: string
}

/** Datum + relativ status ("5 dagar kvar") med textfärg utifrån trafikljus. */
export function DeadlineBadge({
  date,
  completed = false,
  showEmpty = false,
  today: todayProp,
  className = '',
}: DeadlineBadgeProps) {
  const todayFromHook = useToday()
  const today = todayProp ?? todayFromHook
  const info = getDeadlineInfo(date, completed, today)

  if (info.status === 'none') {
    if (!showEmpty) return null
    return <span className={`text-sm text-muted-strong ${className}`.trim()}>Inget datum</span>
  }

  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm ${info.textClass} ${className}`.trim()}>
      {info.dateLabel ? <span>{info.dateLabel}</span> : null}
      {info.relativeLabel ? <span className="font-medium">{info.relativeLabel}</span> : null}
    </span>
  )
}
