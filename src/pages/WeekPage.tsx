import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorNote, Field, PageHeader, fieldClass, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { dueLabel, dueTone } from '../lib/dates'
import { weekTasks } from '../lib/select'
import type { Task } from '../lib/types'

type TaskDraft = { title: string; notes: string; dueDate: string }

export function WeekPage() {
  usePageTitle('Veckans fokus')
  const board = useBoard()
  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editDraft, setEditDraft] = useState<TaskDraft>({ title: '', notes: '', dueDate: '' })
  const [confirmSave, setConfirmSave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Task | null>(null)
  const goals = board.snapshot?.goals ?? []
  const tasks = weekTasks(board.snapshot?.tasks ?? [], goals)
  const open = tasks.filter((task) => !task.completed)
  const done = tasks.filter((task) => task.completed)

  async function toggle(id: string, completed: boolean) {
    setError(null)
    try {
      await board.patchTask(id, { completed })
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

  function openEdit(task: Task) {
    setEditingTask(task)
    setEditDraft({
      title: task.title,
      notes: task.notes,
      dueDate: task.due_date ?? '',
    })
    setConfirmSave(false)
    setConfirmError(null)
  }

  return (
    <div>
      <PageHeader
        title="Veckans fokus"
        lede="Aktiviteter du själv har markerat för veckan. Bocka av dem här, utan kalender eller påminnelser."
      />
      {error ? <div className="mb-4"><ErrorNote>{error}</ErrorNote></div> : null}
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
            onToggle={toggle}
            onEdit={openEdit}
            onDelete={(task) => {
              setConfirmDelete(task)
              setConfirmError(null)
            }}
            empty="Allt i veckans fokus är avbockat."
          />
          {done.length > 0 ? (
            <TaskGroup
              title="Klart"
              tasks={done}
              goals={goals}
              onToggle={toggle}
              onEdit={openEdit}
              onDelete={(task) => {
                setConfirmDelete(task)
                setConfirmError(null)
              }}
              empty=""
            />
          ) : null}
        </div>
      )}

      {editingTask ? (
        <Dialog
          title="Redigera aktivitet"
          onClose={() => {
            if (busy) return
            setEditingTask(null)
            setConfirmSave(false)
          }}
        >
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!editDraft.title.trim()) {
                setError('Aktiviteten behöver en titel.')
                return
              }
              setError(null)
              setConfirmSave(true)
              setConfirmError(null)
            }}
          >
            <Field label="Titel">
              <input
                className={fieldClass}
                value={editDraft.title}
                onChange={(event) => setEditDraft((current) => ({ ...current, title: event.target.value }))}
                required
              />
            </Field>
            <Field label="Beskrivning / anteckning">
              <textarea
                className={`${fieldClass} min-h-24 resize-y`}
                value={editDraft.notes}
                onChange={(event) => setEditDraft((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Valfri beskrivning eller anteckning i fritext…"
              />
            </Field>
            <Field label="Datum" hint="Valfritt.">
              <input
                className={fieldClass}
                type="date"
                value={editDraft.dueDate}
                onChange={(event) => setEditDraft((current) => ({ ...current, dueDate: event.target.value }))}
              />
            </Field>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit">Spara ändringar</Button>
          </form>
        </Dialog>
      ) : null}

      {confirmSave && editingTask ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för aktiviteten “${editDraft.title.trim() || editingTask.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSave(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.patchTask(editingTask.id, {
                title: editDraft.title,
                notes: editDraft.notes,
                due_date: editDraft.dueDate || null,
              })
              setConfirmSave(false)
              setEditingTask(null)
            })
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Ta bort aktiviteten?"
          description={`Är du säker på att du vill ta bort aktiviteten “${confirmDelete.title}”? Det går inte att ångra.`}
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeTask(confirmDelete.id)
              setConfirmDelete(null)
            })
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
  onEdit,
  onDelete,
  empty,
}: {
  title: string
  tasks: Task[]
  goals: { id: string; title: string }[]
  onToggle: (id: string, completed: boolean) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  empty: string
}) {
  return (
    <Card>
      <h2 className="font-display text-2xl font-medium">{title}</h2>
      {tasks.length === 0 ? <p className="mt-3 text-sm text-muted">{empty}</p> : null}
      <ul className="mt-2 divide-y divide-line">
        {tasks.map((task) => {
          const goal = goals.find((item) => item.id === task.goal_id)
          const tone = dueTone(task.due_date)
          return (
            <li key={task.id} className="py-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5"
                  checked={task.completed}
                  onChange={() => onToggle(task.id, !task.completed)}
                  aria-label={`Markera ${task.title}`}
                />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${task.completed ? 'text-muted line-through' : ''}`}>{task.title}</p>
                  <p className="text-xs text-muted">
                    <Link to={`/mal/${task.goal_id}`} className="underline-offset-2 hover:underline">{goal?.title}</Link>
                    {dueLabel(task.due_date) ? (
                      <span className={tone === 'overdue' && !task.completed ? ' text-rose' : ''}> · {dueLabel(task.due_date)}</span>
                    ) : null}
                  </p>
                  {task.notes ? (
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-muted">{task.notes}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="min-h-10 px-2 text-xs text-muted" onClick={() => onEdit(task)}>
                      Redigera
                    </button>
                    <button type="button" className="min-h-10 px-2 text-xs text-muted" onClick={() => onDelete(task)}>
                      Ta bort
                    </button>
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
