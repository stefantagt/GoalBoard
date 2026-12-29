import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DeadlineBadge } from '../components/DeadlineBadge'
import { GoalFields, goalToDraft } from '../components/forms'
import { GoalProgress } from '../components/GoalProgress'
import {
  CreateMilestoneDialog,
  MilestoneManageDialog,
  MilestoneRow,
} from '../components/MilestoneDialogs'
import { CreateTaskDialog, emptyTaskDraft, TaskManageDialog, type TaskDraft } from '../components/TaskDialogs'
import { TaskRow } from '../components/TaskRow'
import { Button, Card, ConfirmDialog, Dialog, ErrorNote, PageHeader, StatusBadge, UnsavedChangesDialog, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { formatDate } from '../lib/dates'
import { getDeadlineInfo } from '../lib/deadlineStatus'
import { hasDraftChanges } from '../lib/draftChanges'
import { categoryLabel, goalStatusLabel, projectStatusLabel } from '../lib/labels'
import { milestonesFor, projectsForGoal, tasksFor } from '../lib/select'
import { useToday } from '../lib/useToday'
import { validateGoalTitle, validateMilestoneTitle, validateTaskTitle } from '../lib/titleValidation'
import type { GoalDraft, Milestone, Task } from '../lib/types'

export function GoalDetailPage() {
  const { goalId = '' } = useParams()
  const navigate = useNavigate()
  const today = useToday()
  const board = useBoard()
  const goal = board.snapshot?.goals.find((item) => item.id === goalId)
  const milestones = milestonesFor(board.snapshot?.milestones ?? [], goalId)
  const tasks = tasksFor(board.snapshot?.tasks ?? [], goalId)
  const projects = projectsForGoal(board.snapshot?.projects ?? [], goalId)

  const [managingGoal, setManagingGoal] = useState(false)
  const [draft, setDraft] = useState<GoalDraft | null>(null)
  const [goalBaseline, setGoalBaseline] = useState<GoalDraft | null>(null)
  const [confirmSaveGoal, setConfirmSaveGoal] = useState(false)
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false)
  const [unsavedGoalOpen, setUnsavedGoalOpen] = useState(false)
  const [unsavedGoalError, setUnsavedGoalError] = useState<string | null>(null)
  const [savingUnsavedGoal, setSavingUnsavedGoal] = useState(false)

  const [creatingMilestone, setCreatingMilestone] = useState(false)
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [viewingMilestone, setViewingMilestone] = useState<Milestone | null>(null)

  const [creatingTask, setCreatingTask] = useState(false)
  const [taskDraft, setTaskDraft] = useState<TaskDraft>(emptyTaskDraft)
  const [viewingTask, setViewingTask] = useState<Task | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingCreate, setPendingCreate] = useState(false)
  usePageTitle(goal?.title ?? 'Mål')

  if (!goal) {
    return (
      <div>
        <PageHeader title="Målet finns inte" lede="Det kan ha tagits bort, eller så tillhör det inte ditt konto." />
        <Link to="/mal" className="text-sm font-medium text-sage">Tillbaka till målen</Link>
      </div>
    )
  }

  const currentGoal = goal
  const goalDeadline = getDeadlineInfo(currentGoal.target_date, currentGoal.status === 'completed', today)
  const allTasksDone = tasks.length > 0 && tasks.every((task) => task.completed)
  const liveMilestone = viewingMilestone
    ? milestones.find((item) => item.id === viewingMilestone.id) ?? viewingMilestone
    : null
  const liveTask = viewingTask
    ? tasks.find((item) => item.id === viewingTask.id) ?? viewingTask
    : null
  const draftDeadline = draft
    ? getDeadlineInfo(draft.target_date || null, draft.status === 'completed', today)
    : null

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

  function openManageGoal() {
    const next = goalToDraft(currentGoal)
    setDraft(next)
    setGoalBaseline(next)
    setManagingGoal(true)
    setConfirmSaveGoal(false)
    setConfirmDeleteGoal(false)
    setUnsavedGoalOpen(false)
    setUnsavedGoalError(null)
    setConfirmError(null)
    setError(null)
  }

  function closeManageGoal() {
    setManagingGoal(false)
    setConfirmSaveGoal(false)
    setConfirmDeleteGoal(false)
    setUnsavedGoalOpen(false)
    setUnsavedGoalError(null)
  }

  function requestCloseManageGoal() {
    if (busy || savingUnsavedGoal) return
    if (confirmSaveGoal || confirmDeleteGoal || unsavedGoalOpen) return
    if (draft && goalBaseline && hasDraftChanges(draft, goalBaseline)) {
      setUnsavedGoalError(null)
      setUnsavedGoalOpen(true)
      return
    }
    closeManageGoal()
  }

  async function saveGoalFromUnsaved() {
    if (!draft) return
    const check = validateGoalTitle(draft.title)
    if (!check.valid) {
      setUnsavedGoalError(check.error ?? 'Målet behöver en titel.')
      return
    }
    setSavingUnsavedGoal(true)
    setUnsavedGoalError(null)
    setError(null)
    try {
      const ok = await runConfirm(async () => {
        await board.saveGoal(currentGoal.id, draft)
      })
      if (!ok) {
        setUnsavedGoalOpen(false)
        setError('Kunde inte spara målet.')
        return
      }
      closeManageGoal()
    } finally {
      setSavingUnsavedGoal(false)
    }
  }

  function openCreateMilestone() {
    setMilestoneTitle('')
    setError(null)
    setCreatingMilestone(true)
  }

  function openCreateTask() {
    setTaskDraft(emptyTaskDraft())
    setError(null)
    setCreatingTask(true)
  }

  async function createMilestone(): Promise<boolean> {
    const check = validateMilestoneTitle(milestoneTitle)
    if (!check.valid) {
      setError(check.error ?? 'Delmålet behöver en titel.')
      return false
    }
    setPendingCreate(true)
    setError(null)
    try {
      await board.createMilestone(currentGoal.id, milestoneTitle)
      setCreatingMilestone(false)
      setMilestoneTitle('')
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara delmålet.')
      return false
    } finally {
      setPendingCreate(false)
    }
  }

  async function createTask(): Promise<boolean> {
    const check = validateTaskTitle(taskDraft.title)
    if (!check.valid) {
      setError(check.error ?? 'Aktiviteten behöver en titel.')
      return false
    }
    setPendingCreate(true)
    setError(null)
    try {
      await board.createTask({
        goalId: currentGoal.id,
        title: taskDraft.title,
        notes: taskDraft.notes,
        dueDate: taskDraft.dueDate,
      })
      setCreatingTask(false)
      setTaskDraft(emptyTaskDraft())
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara aktiviteten.')
      return false
    } finally {
      setPendingCreate(false)
    }
  }

  return (
    <div>
      <Link to="/mal" className="mb-4 inline-flex min-h-11 items-center text-sm text-muted">Tillbaka</Link>
      <PageHeader
        eyebrow={categoryLabel(currentGoal.category)}
        title={currentGoal.title}
        lede={currentGoal.description || 'Ingen beskrivning ännu.'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={currentGoal.status} label={goalStatusLabel(currentGoal.status)} />
            <Button variant="secondary" onClick={openManageGoal}>
              Hantera
            </Button>
          </div>
        }
      />

      <Card className={goalDeadline.rowClass}>
        <GoalProgress milestones={milestones} tasks={tasks} status={currentGoal.status} />
        <p className={`mt-3 text-xs leading-5 ${goalDeadline.metaTextClass}`}>
          Delmål och aktiviteter räknas var för sig. Ett mål utan båda är 0 %, eller 100 % när status är uppnått.
        </p>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className={goalDeadline.metaTextClass}>Start</dt>
            <dd>{formatDate(currentGoal.start_date)}</dd>
          </div>
          <div>
            <dt className={goalDeadline.metaTextClass}>Måldatum</dt>
            <dd className="mt-0.5">
              <DeadlineBadge
                date={currentGoal.target_date}
                completed={currentGoal.status === 'completed'}
                today={today}
                showEmpty
              />
            </dd>
          </div>
          <div>
            <dt className={goalDeadline.metaTextClass}>Varför</dt>
            <dd>{currentGoal.why_important || 'Inte ifyllt'}</dd>
          </div>
        </dl>
        {allTasksDone && currentGoal.status === 'active' ? (
          <p className="mt-4 text-sm text-sage-deep">
            Alla aktiviteter är klara. Öppna Hantera när du vill markera målet som uppnått.
          </p>
        ) : null}
      </Card>

      {error && !creatingMilestone && !creatingTask && !managingGoal ? (
        <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-medium">Delmål</h2>
            {milestones.length > 0 ? (
              <Button variant="secondary" className="min-h-10 px-3 text-sm" onClick={openCreateMilestone}>
                Nytt delmål
              </Button>
            ) : null}
          </div>
          {milestones.length === 0 ? (
            <div className="mt-6 text-center">
              <p className="text-sm text-muted">Inga delmål ännu.</p>
              <div className="mt-4">
                <Button onClick={openCreateMilestone}>Nytt delmål</Button>
              </div>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {milestones.map((milestone) => (
                <MilestoneRow
                  key={milestone.id}
                  milestone={milestone}
                  onToggleCompleted={(completed) => void run(() => board.toggleMilestone(milestone.id, completed))}
                  onOpen={() => {
                    setViewingMilestone(milestone)
                    setConfirmError(null)
                    setError(null)
                  }}
                />
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-medium">Aktiviteter</h2>
            {tasks.length > 0 ? (
              <Button variant="secondary" className="min-h-10 px-3 text-sm" onClick={openCreateTask}>
                Ny aktivitet
              </Button>
            ) : null}
          </div>
          {tasks.length === 0 ? (
            <div className="mt-6 text-center">
              <p className="text-sm text-muted">Inga aktiviteter ännu.</p>
              <div className="mt-4">
                <Button onClick={openCreateTask}>Ny aktivitet</Button>
              </div>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onToggleCompleted={(completed) => void run(() => board.patchTask(task.id, { completed }))}
                  onOpen={() => {
                    setViewingTask(task)
                    setConfirmError(null)
                    setError(null)
                  }}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">Kopplade projekt</h2>
          {currentGoal.category === 'egna_projekt' ? (
            <Link to={`/projekt?ny=1&mal=${currentGoal.id}`} className="text-sm font-medium text-sage">Nytt projekt för det här målet</Link>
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

      {managingGoal && draft ? (
        <Dialog title="Hantera mål" onClose={requestCloseManageGoal}>
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              const check = validateGoalTitle(draft.title)
              if (!check.valid) {
                setError(check.error ?? 'Målet behöver en titel.')
                return
              }
              setError(null)
              setConfirmSaveGoal(true)
              setConfirmError(null)
            }}
          >
            <div className={`rounded-2xl px-4 py-3 ${draftDeadline?.rowClass || 'bg-paper'}`}>
              <p className={`text-xs ${draftDeadline?.metaTextClass ?? 'text-muted'}`}>Måldatum</p>
              <DeadlineBadge
                date={draft.target_date || null}
                completed={draft.status === 'completed'}
                today={today}
                showEmpty
                className="mt-1"
              />
            </div>
            <GoalFields draft={draft} onChange={setDraft} />
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">Spara ändringar</Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setConfirmDeleteGoal(true)
                  setConfirmError(null)
                }}
              >
                Ta bort
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}

      {confirmSaveGoal && draft ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för målet “${draft.title.trim() || currentGoal.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSaveGoal(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.saveGoal(currentGoal.id, draft)
              setConfirmSaveGoal(false)
              setManagingGoal(false)
            })
          }}
        />
      ) : null}

      {unsavedGoalOpen && draft ? (
        <UnsavedChangesDialog
          busy={busy || savingUnsavedGoal}
          error={unsavedGoalError}
          onSave={() => void saveGoalFromUnsaved()}
          onDiscard={() => {
            if (busy || savingUnsavedGoal) return
            closeManageGoal()
          }}
          onContinue={() => {
            if (busy || savingUnsavedGoal) return
            setUnsavedGoalOpen(false)
            setUnsavedGoalError(null)
          }}
        />
      ) : null}

      {confirmDeleteGoal ? (
        <ConfirmDialog
          title="Ta bort målet?"
          description="Delmål och aktiviteter som hör till målet tas också bort. Det går inte att ångra."
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDeleteGoal(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeGoal(currentGoal.id)
              setConfirmDeleteGoal(false)
              navigate('/mal')
            })
          }}
        />
      ) : null}

      {creatingMilestone ? (
        <CreateMilestoneDialog
          title={milestoneTitle}
          onChange={setMilestoneTitle}
          pending={pendingCreate}
          error={error}
          onClose={() => {
            if (pendingCreate) return
            setCreatingMilestone(false)
            setError(null)
          }}
          onSubmit={createMilestone}
        />
      ) : null}

      {liveMilestone ? (
        <MilestoneManageDialog
          milestone={liveMilestone}
          busy={busy}
          confirmError={confirmError}
          formError={error}
          onClose={() => {
            if (busy) return
            setViewingMilestone(null)
          }}
          onToggleCompleted={(completed) => void run(() => board.toggleMilestone(liveMilestone.id, completed))}
          onClearFormError={() => setError(null)}
          onClearConfirmError={() => setConfirmError(null)}
          onSave={async (title) => {
            const ok = await runConfirm(async () => {
              await board.saveMilestone(liveMilestone.id, title)
            })
            return ok
          }}
          onDelete={async () => {
            const ok = await runConfirm(async () => {
              await board.removeMilestone(liveMilestone.id)
              setViewingMilestone(null)
            })
            return ok
          }}
        />
      ) : null}

      {creatingTask ? (
        <CreateTaskDialog
          draft={taskDraft}
          onChange={setTaskDraft}
          pending={pendingCreate}
          error={error}
          onClose={() => {
            if (pendingCreate) return
            setCreatingTask(false)
            setError(null)
          }}
          onSubmit={createTask}
        />
      ) : null}

      {liveTask ? (
        <TaskManageDialog
          task={liveTask}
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
          onSave={async (next) => {
            const ok = await runConfirm(async () => {
              await board.patchTask(liveTask.id, {
                title: next.title,
                notes: next.notes,
                due_date: next.dueDate || null,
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
