import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { TaskManageDialog } from '../components/TaskDialogs'
import { TaskRow } from '../components/TaskRow'
import { Button, Card, EmptyState, ErrorNote, PageHeader, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { weekTasks } from '../lib/select'
import type { Task } from '../lib/types'

export function WeekPage() {
  usePageTitle('Veckans fokus')
  const board = useBoard()
  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [viewingTask, setViewingTask] = useState<Task | null>(null)
  const goals = board.snapshot?.goals ?? []
  const allTasks = board.snapshot?.tasks ?? []
  const tasks = weekTasks(allTasks, goals)
  const open = tasks.filter((task) => !task.completed)
  const done = tasks.filter((task) => task.completed)
  // Resolve from the full snapshot so toggling week_focus off does not freeze a stale copy.
  const liveTask = viewingTask
    ? allTasks.find((item) => item.id === viewingTask.id) ?? null
    : null

  useEffect(() => {
    if (viewingTask && !liveTask) setViewingTask(null)
  }, [viewingTask, liveTask])

  async function run(action: () => Promise<void>) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte uppdatera aktiviteten.')
    }
  }

  async function runConfirm(action: () => Promise<void>) {
    setBusy(true)
    setConfirmError(null)
    try {
      await action()
      return true
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Kunde inte spara.')
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Veckans fokus"
        lede="Aktiviteter du själv har markerat för veckan. Bocka av dem här, utan kalender eller påminnelser."
      />
      {error && !viewingTask ? <div className="mb-4"><ErrorNote>{error}</ErrorNote></div> : null}
      {tasks.length === 0 ? (
        <EmptyState
          title="Inget är markerat för veckan"
          body="Öppna ett mål och välj Lägg i veckan på de aktiviteter som ska få plats nu."
          action={<Link to="/mal"><Button>Gå till målen</Button></Link>}
        />
      ) : (
        <div className="grid gap-4">
          <TaskGroup
            title="Att göra"
            tasks={open}
            goals={goals}
            onToggle={(id, completed) => void run(() => board.patchTask(id, { completed }))}
            onOpen={(task) => {
              setViewingTask(task)
              setConfirmError(null)
              setError(null)
            }}
            empty="Allt i veckans fokus är avbockat."
          />
          {done.length > 0 ? (
            <TaskGroup
              title="Klart"
              tasks={done}
              goals={goals}
              onToggle={(id, completed) => void run(() => board.patchTask(id, { completed }))}
              onOpen={(task) => {
                setViewingTask(task)
                setConfirmError(null)
                setError(null)
              }}
              empty=""
            />
          ) : null}
        </div>
      )}

      {liveTask ? (
        <TaskManageDialog
          task={liveTask}
          goalTitle={goals.find((goal) => goal.id === liveTask.goal_id)?.title}
          busy={busy}
          confirmError={confirmError}
          formError={error}
          onClose={() => {
            if (busy) return
            setViewingTask(null)
          }}
          onToggleCompleted={(completed) => void run(() => board.patchTask(liveTask.id, { completed }))}
          onToggleWeekFocus={(weekFocus) => void run(() => board.patchTask(liveTask.id, { week_focus: weekFocus }))}
          onClearFormError={() => setError(null)}
          onClearConfirmError={() => setConfirmError(null)}
          onSave={async (draft) => {
            const ok = await runConfirm(async () => {
              await board.patchTask(liveTask.id, {
                title: draft.title,
                notes: draft.notes,
                due_date: draft.dueDate || null,
              })
            })
            return ok
          }}
          onDelete={async () => {
            const ok = await runConfirm(async () => {
              await board.removeTask(liveTask.id)
              setViewingTask(null)
            })
            return ok
          }}
        />
      ) : null}
    </div>
  )
}

function TaskGroup({
  title,
  tasks,
  goals,
  onToggle,
  onOpen,
  empty,
}: {
  title: string
  tasks: Task[]
  goals: { id: string; title: string }[]
  onToggle: (id: string, completed: boolean) => void
  onOpen: (task: Task) => void
  empty: string
}) {
  return (
    <Card>
      <h2 className="font-display text-2xl font-medium">{title}</h2>
      {tasks.length === 0 ? <p className="mt-3 text-sm text-muted">{empty}</p> : null}
      <ul className="mt-2 divide-y divide-line">
        {tasks.map((task) => {
          const goal = goals.find((item) => item.id === task.goal_id)
          return (
            <TaskRow
              key={task.id}
              task={task}
              meta={goal?.title}
              onToggleCompleted={(completed) => onToggle(task.id, completed)}
              onOpen={() => onOpen(task)}
            />
          )
        })}
      </ul>
    </Card>
  )
}
