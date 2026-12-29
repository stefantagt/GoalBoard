import { Link } from 'react-router-dom'
import { DeadlineBadge } from '../components/DeadlineBadge'
import { GoalProgress } from '../components/GoalProgress'
import { Button, Card, EmptyState, PageHeader, StatusBadge, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { formatLongDate } from '../lib/dates'
import { getDeadlineInfo } from '../lib/deadlineStatus'
import { categoryLabel, goalStatusLabel } from '../lib/labels'
import { countGoals, importantGoals, milestonesFor, nextTasks, tasksFor, weekTasks } from '../lib/select'
import { useToday } from '../lib/useToday'
import type { Task } from '../lib/types'

const tileFocus =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper'

export function DashboardPage() {
  usePageTitle('Översikt')
  const today = useToday()
  const board = useBoard()
  const goals = board.snapshot?.goals ?? []
  const milestones = board.snapshot?.milestones ?? []
  const tasks = board.snapshot?.tasks ?? []
  const focus = weekTasks(tasks, goals).filter((task) => !task.completed).slice(0, 3)
  const upcoming = nextTasks(tasks, goals)
  const highlighted = importantGoals(goals)
  const active = countGoals(goals, 'active')
  const completed = countGoals(goals, 'completed')

  return (
    <div>
      <PageHeader
        eyebrow={formatLongDate(today)}
        title="Översikt"
        lede="En lugn bild av vad som är igång, vad som är klart och vad som väntar härnäst."
        action={<Link to="/mal?ny=1"><Button>Nytt mål</Button></Link>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Aktiva mål" value={active} to="/mal?status=active" />
        <Stat label="Uppnådda mål" value={completed} to="/mal?status=completed" />
        <Stat
          label="Kvar i veckans fokus"
          value={weekTasks(tasks, goals).filter((task) => !task.completed).length}
          to="/vecka"
        />
      </div>

      {goals.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Inga mål ännu"
            body="Börja med ett mål som betyder något just nu. Du kan dela upp det i delmål och aktiviteter efteråt."
            action={<Link to="/mal?ny=1"><Button>Skapa ditt första mål</Button></Link>}
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card>
            <SectionTitle title="Veckans fokus" href="/vecka" linkLabel="Visa veckan" />
            <TaskList tasks={focus} goals={goals} today={today} empty="Inget är markerat för veckan." />
          </Card>
          <Card>
            <SectionTitle title="Nästa aktiviteter" href="/mal" linkLabel="Alla mål" />
            <TaskList tasks={upcoming} goals={goals} today={today} empty="Inga öppna aktiviteter på aktiva mål." />
          </Card>
        </div>
      )}

      {highlighted.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-3 font-display text-2xl font-medium">Viktigaste målen</h2>
          <p className="mb-4 text-sm text-muted">Aktiva mål med närmast måldatum visas först.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {highlighted.map((goal) => {
              const goalMilestones = milestonesFor(milestones, goal.id)
              const goalTasks = tasksFor(tasks, goal.id)
              const deadline = getDeadlineInfo(goal.target_date, goal.status === 'completed', today)
              return (
                <Link
                  key={goal.id}
                  to={`/mal/${goal.id}`}
                  className={`rounded-3xl border border-line p-5 transition hover:-translate-y-0.5 hover:border-sage/40 ${deadline.rowClass || 'bg-card'} ${tileFocus}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`text-xs ${deadline.metaTextClass}`}>{categoryLabel(goal.category)}</p>
                      <h3 className="mt-1 text-lg font-medium">{goal.title}</h3>
                    </div>
                    <StatusBadge status={goal.status} label={goalStatusLabel(goal.status)} />
                  </div>
                  <div className="mt-5">
                    <GoalProgress milestones={goalMilestones} tasks={goalTasks} status={goal.status} compact />
                    <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-xs">
                      <span className={deadline.metaTextClass}>Måldatum</span>
                      <DeadlineBadge
                        date={goal.target_date}
                        completed={goal.status === 'completed'}
                        today={today}
                        showEmpty
                        className="text-xs"
                      />
                    </p>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function Stat({ label, value, to }: { label: string; value: number; to: string }) {
  return (
    <Link
      to={to}
      className={`rounded-3xl border border-line bg-card p-5 shadow-[0_1px_0_rgba(28,25,23,0.03)] transition hover:-translate-y-0.5 hover:border-sage/40 ${tileFocus}`}
    >
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 font-display text-5xl leading-none">{value}</p>
    </Link>
  )
}

function SectionTitle({ title, href, linkLabel }: { title: string; href: string; linkLabel: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="font-display text-2xl font-medium">
        <Link to={href} className={`rounded-sm transition hover:text-sage ${tileFocus}`}>
          {title}
        </Link>
      </h2>
      <Link to={href} className={`rounded-sm text-sm font-medium text-sage ${tileFocus}`}>
        {linkLabel}
      </Link>
    </div>
  )
}

function TaskList({
  tasks,
  goals,
  today,
  empty,
}: {
  tasks: Pick<Task, 'id' | 'title' | 'goal_id' | 'due_date' | 'completed'>[]
  goals: { id: string; title: string }[]
  today: Date
  empty: string
}) {
  if (tasks.length === 0) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => {
        const goal = goals.find((item) => item.id === task.goal_id)
        const deadline = getDeadlineInfo(task.due_date, task.completed, today)
        return (
          <li key={task.id}>
            <Link
              to={`/mal/${task.goal_id}`}
              className={`-mx-2 flex flex-col gap-1 rounded-xl px-2 py-3 transition sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
                deadline.rowClass || 'hover:bg-ink/[0.04]'
              } ${tileFocus}`}
            >
              <span className="min-w-0">
                <span
                  className={`block truncate text-sm font-medium sm:whitespace-normal ${
                    task.completed ? `${deadline.metaTextClass} line-through` : ''
                  }`}
                >
                  {task.title}
                </span>
                <span className={`block text-xs ${deadline.metaTextClass}`}>{goal?.title}</span>
              </span>
              <DeadlineBadge
                date={task.due_date}
                completed={task.completed}
                today={today}
                className="text-xs sm:shrink-0"
              />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
