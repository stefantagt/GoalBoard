import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { GoalFields, goalToDraft } from '../components/forms'
import { GoalProgress } from '../components/GoalProgress'
import { Button, Card, ConfirmDialog, Dialog, ErrorNote, Field, PageHeader, StatusBadge, fieldClass, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { dueLabel, dueTone, formatDate } from '../lib/dates'
import { categoryLabel, goalStatusLabel, projectStatusLabel } from '../lib/labels'
import { milestonesFor, projectsForGoal, tasksFor } from '../lib/select'
import type { GoalDraft, Task } from '../lib/types'

type TaskDraft = { title: string; notes: string; dueDate: string }

export function GoalDetailPage() {
  const { goalId = '' } = useParams()
  const navigate = useNavigate()
  const board = useBoard()
  const goal = board.snapshot?.goals.find((item) => item.id === goalId)
  const milestones = milestonesFor(board.snapshot?.milestones ?? [], goalId)
  const tasks = tasksFor(board.snapshot?.tasks ?? [], goalId)
  const projects = projectsForGoal(board.snapshot?.projects ?? [], goalId)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<GoalDraft | null>(null)
  const [confirmSaveGoal, setConfirmSaveGoal] = useState(false)
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null)
  const [editingMilestoneTitle, setEditingMilestoneTitle] = useState('')
  const [confirmSaveMilestone, setConfirmSaveMilestone] = useState<{ id: string; title: string } | null>(null)
  const [confirmDeleteMilestone, setConfirmDeleteMilestone] = useState<{ id: string; title: string } | null>(null)
  const [taskDraft, setTaskDraft] = useState<TaskDraft>({ title: '', notes: '', dueDate: '' })
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editTaskDraft, setEditTaskDraft] = useState<TaskDraft>({ title: '', notes: '', dueDate: '' })
  const [confirmSaveTask, setConfirmSaveTask] = useState(false)
  const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  usePageTitle(goal?.title ?? 'Mål')

  if (!goal) {
    return (
      <div>
        <PageHeader title="Målet finns inte" lede="Det kan ha tagits bort, eller så tillhör det inte ditt konto." />
        <Link to="/mal" className="text-sm font-medium text-sage">Tillbaka till målen</Link>
      </div>
    )
  }

  const allTasksDone = tasks.length > 0 && tasks.every((task) => task.completed)

  async function run(action: () => Promise<void>) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara.')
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

  function openEditTask(task: Task) {
    setEditingTask(task)
    setEditTaskDraft({
      title: task.title,
      notes: task.notes,
      dueDate: task.due_date ?? '',
    })
    setConfirmSaveTask(false)
    setConfirmError(null)
  }

  return (
    <div>
      <Link to="/mal" className="mb-4 inline-flex min-h-11 items-center text-sm text-muted">Tillbaka</Link>
      <PageHeader
        eyebrow={categoryLabel(goal.category)}
        title={goal.title}
        lede={goal.description || 'Ingen beskrivning ännu.'}
        action={<StatusBadge status={goal.status} label={goalStatusLabel(goal.status)} />}
      />

      <Card>
        <GoalProgress milestones={milestones} tasks={tasks} status={goal.status} />
        <p className="mt-3 text-xs leading-5 text-muted">
          Delmål och aktiviteter räknas var för sig. Ett mål utan båda är 0 %, eller 100 % när status är uppnått.
        </p>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Start</dt>
            <dd>{formatDate(goal.start_date)}</dd>
          </div>
          <div>
            <dt className="text-muted">Måldatum</dt>
            <dd>{formatDate(goal.target_date)}</dd>
          </div>
          <div>
            <dt className="text-muted">Varför</dt>
            <dd>{goal.why_important || 'Inte ifyllt'}</dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setDraft(goalToDraft(goal))
              setEditing(true)
              setConfirmSaveGoal(false)
              setConfirmError(null)
            }}
          >
            Redigera
          </Button>
          <Button
            variant="secondary"
            onClick={() => void run(() => board.changeGoalStatus(goal.id, goal.status === 'archived' ? 'active' : 'archived'))}
          >
            {goal.status === 'archived' ? 'Återställ' : 'Arkivera'}
          </Button>
          {goal.status !== 'completed' ? (
            <Button variant="secondary" onClick={() => void run(() => board.changeGoalStatus(goal.id, 'completed'))}>Markera som uppnått</Button>
          ) : null}
          <Button
            variant="danger"
            onClick={() => {
              setConfirmDelete(true)
              setConfirmError(null)
            }}
          >
            Ta bort
          </Button>
        </div>
        {allTasksDone && goal.status === 'active' ? (
          <p className="mt-4 text-sm text-sage-deep">Alla aktiviteter är klara. Du kan markera målet som uppnått när det känns rätt.</p>
        ) : null}
      </Card>

      {error ? <div className="mt-4"><ErrorNote>{error}</ErrorNote></div> : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-2xl font-medium">Delmål</h2>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const title = milestoneTitle
              setMilestoneTitle('')
              void run(() => board.createMilestone(goal.id, title))
            }}
          >
            <div className="min-w-0 flex-1">
              <Field label="Nytt delmål">
                <input
                  className={fieldClass}
                  value={milestoneTitle}
                  onChange={(event) => setMilestoneTitle(event.target.value)}
                  placeholder="T.ex. Första utkastet klart"
                />
              </Field>
            </div>
            <Button type="submit" className="mt-7 shrink-0">Lägg till</Button>
          </form>
          <ul className="mt-4 divide-y divide-line">
            {milestones.map((milestone) => (
              <li key={milestone.id} className="py-3">
                {editingMilestoneId === milestone.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      if (!editingMilestoneTitle.trim()) {
                        setError('Delmålet behöver en titel.')
                        return
                      }
                      setError(null)
                      setConfirmSaveMilestone({ id: milestone.id, title: editingMilestoneTitle })
                      setConfirmError(null)
                    }}
                  >
                    <input
                      className="min-h-11 flex-1 rounded-xl border border-line px-3 text-base"
                      value={editingMilestoneTitle}
                      onChange={(event) => setEditingMilestoneTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setEditingMilestoneId(null)
                          setEditingMilestoneTitle('')
                        }
                      }}
                      placeholder="Delmålstitel"
                      aria-label="Redigera delmål"
                      autoFocus
                    />
                    <Button type="submit">Spara</Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setEditingMilestoneId(null)
                        setEditingMilestoneTitle('')
                      }}
                    >
                      Avbryt
                    </Button>
                  </form>
                ) : (
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={milestone.completed}
                      onChange={() => void run(() => board.toggleMilestone(milestone.id, !milestone.completed))}
                      aria-label={`Markera ${milestone.title}`}
                    />
                    <span className={`flex-1 text-sm ${milestone.completed ? 'text-muted line-through' : ''}`}>{milestone.title}</span>
                    <button
                      type="button"
                      className="min-h-11 px-2 text-xs text-muted"
                      onClick={() => {
                        setEditingMilestoneId(milestone.id)
                        setEditingMilestoneTitle(milestone.title)
                      }}
                    >
                      Redigera
                    </button>
                    <button
                      type="button"
                      className="min-h-11 px-2 text-xs text-muted"
                      onClick={() => {
                        setConfirmDeleteMilestone({ id: milestone.id, title: milestone.title })
                        setConfirmError(null)
                      }}
                    >
                      Ta bort
                    </button>
                  </div>
                )}
              </li>
            ))}
            {milestones.length === 0 ? <li className="py-3 text-sm text-muted">Inga delmål ännu.</li> : null}
          </ul>
        </Card>

        <Card>
          <h2 className="font-display text-2xl font-medium">Aktiviteter</h2>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              const next = taskDraft
              setTaskDraft({ title: '', notes: '', dueDate: '' })
              void run(() =>
                board.createTask({
                  goalId: goal.id,
                  title: next.title,
                  notes: next.notes,
                  dueDate: next.dueDate,
                }),
              )
            }}
          >
            <Field label="Aktivitet / Titel">
              <input
                className={fieldClass}
                value={taskDraft.title}
                onChange={(event) => setTaskDraft((current) => ({ ...current, title: event.target.value }))}
                placeholder="Vad ska göras?"
                required
              />
            </Field>
            <Field label="Beskrivning / anteckning">
              <textarea
                className={`${fieldClass} min-h-20 resize-y`}
                value={taskDraft.notes}
                onChange={(event) => setTaskDraft((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Valfri beskrivning eller anteckning i fritext…"
              />
            </Field>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label="Datum" hint="Valfritt.">
                  <input
                    className={fieldClass}
                    type="date"
                    value={taskDraft.dueDate}
                    onChange={(event) => setTaskDraft((current) => ({ ...current, dueDate: event.target.value }))}
                  />
                </Field>
              </div>
              <Button type="submit" className="shrink-0">Lägg till</Button>
            </div>
          </form>
          <ul className="mt-4 divide-y divide-line">
            {tasks.map((task) => {
              const tone = dueTone(task.due_date)
              return (
                <li key={task.id} className="py-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5"
                      checked={task.completed}
                      onChange={() => void run(() => board.patchTask(task.id, { completed: !task.completed }))}
                      aria-label={`Markera ${task.title}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium ${task.completed ? 'text-muted line-through' : ''}`}>{task.title}</p>
                      {dueLabel(task.due_date) ? (
                        <p className={`text-xs ${tone === 'overdue' && !task.completed ? 'text-rose' : 'text-muted'}`}>{dueLabel(task.due_date)}</p>
                      ) : null}
                      {task.notes ? (
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-muted">{task.notes}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-8">
                    <button
                      type="button"
                      className={`min-h-10 rounded-full px-3 text-xs font-medium ${task.week_focus ? 'bg-sage-soft text-sage-deep' : 'bg-paper text-muted'}`}
                      onClick={() => void run(() => board.patchTask(task.id, { week_focus: !task.week_focus }))}
                    >
                      {task.week_focus ? 'I veckans fokus' : 'Lägg i veckan'}
                    </button>
                    <button type="button" className="min-h-10 px-2 text-xs text-muted" onClick={() => openEditTask(task)}>
                      Redigera
                    </button>
                    <button
                      type="button"
                      className="min-h-10 px-2 text-xs text-muted"
                      onClick={() => {
                        setConfirmDeleteTask(task)
                        setConfirmError(null)
                      }}
                    >
                      Ta bort
                    </button>
                  </div>
                </li>
              )
            })}
            {tasks.length === 0 ? <li className="py-3 text-sm text-muted">Inga aktiviteter ännu.</li> : null}
          </ul>
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">Kopplade projekt</h2>
          {goal.category === 'egna_projekt' ? (
            <Link to={`/projekt?ny=1&mal=${goal.id}`} className="text-sm font-medium text-sage">Nytt projekt för det här målet</Link>
          ) : null}
        </div>
        {projects.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Inget projekt är kopplat. Kopplingen är frivillig och görs under Mina projekt.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {projects.map((project) => (
              <li key={project.id} className="flex items-center justify-between py-3 text-sm">
                <Link to="/projekt" className="font-medium">{project.name}</Link>
                <span className="text-muted">{projectStatusLabel(project.status)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && draft ? (
        <Dialog
          title="Redigera mål"
          onClose={() => {
            if (busy) return
            setEditing(false)
            setConfirmSaveGoal(false)
          }}
        >
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              if (!draft.title.trim()) {
                setError('Målet behöver en titel.')
                return
              }
              setError(null)
              setConfirmSaveGoal(true)
              setConfirmError(null)
            }}
          >
            <GoalFields draft={draft} onChange={setDraft} />
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit">Spara ändringar</Button>
          </form>
        </Dialog>
      ) : null}

      {confirmSaveGoal && draft ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för målet “${draft.title.trim() || goal.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSaveGoal(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.saveGoal(goal.id, draft)
              setConfirmSaveGoal(false)
              setEditing(false)
            })
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Ta bort målet?"
          description="Delmål och aktiviteter som hör till målet tas också bort. Det går inte att ångra."
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeGoal(goal.id)
              setConfirmDelete(false)
              navigate('/mal')
            })
          }}
        />
      ) : null}

      {confirmSaveMilestone ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för delmålet “${confirmSaveMilestone.title.trim() || 'utan titel'}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSaveMilestone(null)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.saveMilestone(confirmSaveMilestone.id, confirmSaveMilestone.title)
              setConfirmSaveMilestone(null)
              setEditingMilestoneId(null)
              setEditingMilestoneTitle('')
            })
          }}
        />
      ) : null}

      {confirmDeleteMilestone ? (
        <ConfirmDialog
          title="Ta bort delmålet?"
          description={`Är du säker på att du vill ta bort delmålet “${confirmDeleteMilestone.title}”? Det går inte att ångra.`}
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDeleteMilestone(null)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeMilestone(confirmDeleteMilestone.id)
              setConfirmDeleteMilestone(null)
            })
          }}
        />
      ) : null}

      {editingTask ? (
        <Dialog
          title="Redigera aktivitet"
          onClose={() => {
            if (busy) return
            setEditingTask(null)
            setConfirmSaveTask(false)
          }}
        >
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!editTaskDraft.title.trim()) {
                setError('Aktiviteten behöver en titel.')
                return
              }
              setError(null)
              setConfirmSaveTask(true)
              setConfirmError(null)
            }}
          >
            <Field label="Titel">
              <input
                className={fieldClass}
                value={editTaskDraft.title}
                onChange={(event) => setEditTaskDraft((current) => ({ ...current, title: event.target.value }))}
                required
              />
            </Field>
            <Field label="Beskrivning / anteckning">
              <textarea
                className={`${fieldClass} min-h-24 resize-y`}
                value={editTaskDraft.notes}
                onChange={(event) => setEditTaskDraft((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Valfri beskrivning eller anteckning i fritext…"
              />
            </Field>
            <Field label="Datum" hint="Valfritt.">
              <input
                className={fieldClass}
                type="date"
                value={editTaskDraft.dueDate}
                onChange={(event) => setEditTaskDraft((current) => ({ ...current, dueDate: event.target.value }))}
              />
            </Field>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit">Spara ändringar</Button>
          </form>
        </Dialog>
      ) : null}

      {confirmSaveTask && editingTask ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för aktiviteten “${editTaskDraft.title.trim() || editingTask.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSaveTask(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.patchTask(editingTask.id, {
                title: editTaskDraft.title,
                notes: editTaskDraft.notes,
                due_date: editTaskDraft.dueDate || null,
              })
              setConfirmSaveTask(false)
              setEditingTask(null)
            })
          }}
        />
      ) : null}

      {confirmDeleteTask ? (
        <ConfirmDialog
          title="Ta bort aktiviteten?"
          description={`Är du säker på att du vill ta bort aktiviteten “${confirmDeleteTask.title}”? Det går inte att ångra.`}
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDeleteTask(null)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeTask(confirmDeleteTask.id)
              setConfirmDeleteTask(null)
            })
          }}
        />
      ) : null}
    </div>
  )
}
