import { getDeadlineInfo } from '../lib/deadlineStatus'
import { useToday } from '../lib/useToday'

type DeadlineBadgeProps = {
  date: string | null | undefined
  completed?: boolean
  /** Visa "Inget datum" när datum saknas. Standard: dölj helt. */
  showEmpty?: boolean
  /** Synkad "idag" från förälder – undviker egen useToday-timer. */
  today?: Date
  className?: string
}

type DeadlineBadgeViewProps = Omit<DeadlineBadgeProps, 'today'> & { today: Date }

/** Datum + relativ status ("5 dagar kvar") med textfärg utifrån trafikljus. */
export function DeadlineBadge(props: DeadlineBadgeProps) {
  if (props.today) {
    return <DeadlineBadgeView {...props} today={props.today} />
  }
  return <DeadlineBadgeWithToday {...props} />
}

function DeadlineBadgeWithToday(props: Omit<DeadlineBadgeProps, 'today'>) {
  const today = useToday()
  return <DeadlineBadgeView {...props} today={today} />
}

function DeadlineBadgeView({
  date,
  completed = false,
  showEmpty = false,
  today,
  className = '',
}: DeadlineBadgeViewProps) {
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
