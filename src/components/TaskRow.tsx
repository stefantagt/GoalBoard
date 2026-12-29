import { StickyNote } from 'lucide-react'
import { getDeadlineInfo } from '../lib/deadlineStatus'
import { useToday } from '../lib/useToday'
import type { Task } from '../lib/types'
import { DeadlineBadge } from './DeadlineBadge'

type TaskRowProps = {
  task: Task
  meta?: string | null
  onToggleCompleted: (completed: boolean) => void
  onOpen: () => void
}

/** Compact activity row: checkbox and clickable text are siblings (never nested). */
export function TaskRow({ task, meta, onToggleCompleted, onOpen }: TaskRowProps) {
  const today = useToday()
  const info = getDeadlineInfo(task.due_date, task.completed, today)
  const hasNotes = Boolean(task.notes.trim())
  const showHints = Boolean(info.dateLabel || task.week_focus || hasNotes)

  return (
    <li className={`-mx-2 flex items-start gap-3 rounded-2xl px-2 py-3 ${info.rowClass}`.trim()}>
      <input
        type="checkbox"
        className="mt-1 h-5 w-5 shrink-0"
        checked={task.completed}
        onChange={(event) => onToggleCompleted(event.target.checked)}
        aria-label={`Markera ${task.title}`}
      />
      <button
        type="button"
        className="min-w-0 flex-1 rounded-xl px-1 py-0.5 text-left transition hover:bg-ink/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/30"
        onClick={onOpen}
      >
        <span
          className={`block text-sm font-medium ${
            task.completed ? `${info.metaTextClass} line-through` : ''
          }`}
        >
          {task.title}
        </span>
        {meta ? <span className={`mt-0.5 block text-xs ${info.metaTextClass}`}>{meta}</span> : null}
        {showHints ? (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {info.dateLabel ? (
              <DeadlineBadge date={task.due_date} completed={task.completed} today={today} className="text-xs" />
            ) : null}
            {task.week_focus ? <span className="text-sage-deep">Veckans fokus</span> : null}
            {hasNotes ? (
              <span className={`inline-flex items-center gap-1 ${info.metaTextClass}`}>
                <StickyNote className="h-3 w-3" aria-hidden />
                Anteckning
              </span>
            ) : null}
          </span>
        ) : null}
      </button>
    </li>
  )
}
