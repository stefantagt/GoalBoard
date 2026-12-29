import { useEffect, useState } from 'react'
import { hasDraftChanges } from '../lib/draftChanges'
import { validateTaskTitle } from '../lib/titleValidation'
import type { Task } from '../lib/types'
import { getDeadlineInfo } from '../lib/deadlineStatus'
import { useToday } from '../lib/useToday'
import { DeadlineBadge } from './DeadlineBadge'
import { Button, ConfirmDialog, Dialog, ErrorNote, Field, UnsavedChangesDialog, fieldClass } from './ui'

export type TaskDraft = { title: string; notes: string; dueDate: string }

export const emptyTaskDraft = (): TaskDraft => ({ title: '', notes: '', dueDate: '' })

export function taskToDraft(task: Task): TaskDraft {
  return {
    title: task.title,
    notes: task.notes,
    dueDate: task.due_date ?? '',
  }
}

export function CreateTaskDialog({
  draft,
  onChange,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  draft: TaskDraft
  onChange: (draft: TaskDraft) => void
  pending?: boolean
  error?: string | null
  onClose: () => void
  onSubmit: () => Promise<boolean>
}) {
  const [unsavedOpen, setUnsavedOpen] = useState(false)
  const [unsavedError, setUnsavedError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = hasDraftChanges(draft, emptyTaskDraft())
  const blocked = Boolean(pending) || saving

  function requestClose() {
    if (blocked) return
    if (dirty) {
      setUnsavedError(null)
      setUnsavedOpen(true)
      return
    }
    onClose()
  }

  async function saveFromUnsaved() {
    setSaving(true)
    setUnsavedError(null)
    try {
      await onSubmit()
      setUnsavedOpen(false)
    } catch (err) {
      setUnsavedError(err instanceof Error ? err.message : 'Kunde inte spara aktiviteten.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog title="Ny aktivitet" onClose={requestClose}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void onSubmit()
          }}
        >
          <Field label="Aktivitet / Titel">
            <input
              className={fieldClass}
              value={draft.title}
              onChange={(event) => onChange({ ...draft, title: event.target.value })}
              placeholder="Vad ska göras?"
              required
            />
          </Field>
          <Field label="Beskrivning / anteckning">
            <textarea
              className={`${fieldClass} min-h-20 resize-y`}
              value={draft.notes}
              onChange={(event) => onChange({ ...draft, notes: event.target.value })}
              placeholder="Valfri beskrivning eller anteckning i fritext…"
            />
          </Field>
          <Field label="Datum" hint="Valfritt.">
            <input
              className={fieldClass}
              type="date"
              value={draft.dueDate}
              onChange={(event) => onChange({ ...draft, dueDate: event.target.value })}
            />
          </Field>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <Button type="submit" disabled={pending}>
            {pending ? 'Sparar…' : 'Spara aktivitet'}
          </Button>
        </form>
      </Dialog>

      {unsavedOpen ? (
        <UnsavedChangesDialog
          busy={blocked}
          error={unsavedError ?? error}
          onSave={() => void saveFromUnsaved()}
          onDiscard={() => {
            if (blocked) return
            setUnsavedOpen(false)
            onClose()
          }}
          onContinue={() => {
            if (blocked) return
            setUnsavedOpen(false)
            setUnsavedError(null)
          }}
        />
      ) : null}
    </>
  )
}

type TaskManageDialogProps = {
  task: Task
  goalTitle?: string | null
  busy?: boolean
  confirmError?: string | null
  formError?: string | null
  onClose: () => void
  onToggleCompleted: (completed: boolean) => void
  onToggleWeekFocus: (weekFocus: boolean) => void
  onSave: (draft: TaskDraft) => Promise<boolean>
  onDelete: () => Promise<boolean>
  onClearFormError?: () => void
  onClearConfirmError?: () => void
}

/** Read-first activity modal with optional edit mode and ConfirmDialog for save/delete. */
export function TaskManageDialog({
  task,
  goalTitle,
  busy = false,
  confirmError = null,
  formError = null,
  onClose,
  onToggleCompleted,
  onToggleWeekFocus,
  onSave,
  onDelete,
  onClearFormError,
  onClearConfirmError,
}: TaskManageDialogProps) {
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [draft, setDraft] = useState(() => taskToDraft(task))
  const [baseline, setBaseline] = useState(() => taskToDraft(task))
  const [localError, setLocalError] = useState<string | null>(null)
  const [confirmSave, setConfirmSave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [unsavedIntent, setUnsavedIntent] = useState<'close' | 'cancel-edit' | null>(null)
  const [unsavedError, setUnsavedError] = useState<string | null>(null)
  const [savingUnsaved, setSavingUnsaved] = useState(false)
  const [awaitingSaveError, setAwaitingSaveError] = useState(false)
  const today = useToday()
  const deadline = getDeadlineInfo(task.due_date, task.completed, today)
  const error = localError ?? formError ?? confirmError
  const dirty = mode === 'edit' && hasDraftChanges(draft, baseline)
  const blocked = busy || savingUnsaved

  useEffect(() => {
    if (!awaitingSaveError) return
    setAwaitingSaveError(false)
    if (!formError && !confirmError) {
      setLocalError('Kunde inte spara aktiviteten.')
    }
  }, [awaitingSaveError, formError, confirmError])

  function closeFully() {
    onClose()
  }

  function leaveEdit() {
    setMode('view')
    setLocalError(null)
    setConfirmSave(false)
    setUnsavedIntent(null)
    setUnsavedError(null)
  }

  function requestClose() {
    if (blocked) return
    if (confirmSave || confirmDelete || unsavedIntent) return
    if (mode === 'edit' && dirty) {
      setUnsavedError(null)
      setUnsavedIntent('close')
      return
    }
    closeFully()
  }

  function requestCancelEdit() {
    if (blocked) return
    if (dirty) {
      setUnsavedError(null)
      setUnsavedIntent('cancel-edit')
      return
    }
    leaveEdit()
  }

  function startEdit() {
    const next = taskToDraft(task)
    setDraft(next)
    setBaseline(next)
    setLocalError(null)
    onClearFormError?.()
    setConfirmSave(false)
    setUnsavedIntent(null)
    setMode('edit')
  }

  async function saveFromUnsaved() {
    const check = validateTaskTitle(draft.title)
    if (!check.valid) {
      setUnsavedError(check.error ?? 'Aktiviteten behöver en titel.')
      return
    }
    setSavingUnsaved(true)
    setUnsavedError(null)
    onClearFormError?.()
    try {
      const ok = await onSave(draft)
      if (!ok) {
        setUnsavedIntent(null)
        setAwaitingSaveError(true)
        return
      }
      const intent = unsavedIntent
      setUnsavedIntent(null)
      if (intent === 'cancel-edit') {
        setBaseline(draft)
        leaveEdit()
      } else closeFully()
    } catch (err) {
      setUnsavedError(err instanceof Error ? err.message : 'Kunde inte spara aktiviteten.')
    } finally {
      setSavingUnsaved(false)
    }
  }

  return (
    <>
      <Dialog title={mode === 'edit' ? 'Redigera aktivitet' : 'Aktivitet'} onClose={requestClose}>
        {mode === 'view' ? (
          <div className="grid gap-5">
            <div className={`rounded-2xl px-4 py-3 ${deadline.rowClass || 'bg-paper'}`}>
              <h3
                className={`text-lg font-medium ${
                  task.completed ? `${deadline.metaTextClass} line-through` : ''
                }`}
              >
                {task.title}
              </h3>
              {goalTitle ? <p className={`mt-1 text-sm ${deadline.metaTextClass}`}>{goalTitle}</p> : null}
              <div className="mt-2">
                <DeadlineBadge date={task.due_date} completed={task.completed} today={today} showEmpty />
              </div>
            </div>

            {task.notes.trim() ? (
              <div>
                <p className="mb-1.5 text-sm font-medium">Beskrivning / anteckning</p>
                <p className="whitespace-pre-wrap text-sm leading-6 text-muted">{task.notes}</p>
              </div>
            ) : (
              <p className="text-sm text-muted">Ingen beskrivning eller anteckning.</p>
            )}

            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={task.completed}
                onChange={(event) => onToggleCompleted(event.target.checked)}
              />
              Markera som klar
            </label>

            <button
              type="button"
              className={`inline-flex min-h-11 w-fit items-center rounded-full px-3 text-xs font-medium ${
                task.week_focus ? 'bg-sage-soft text-sage-deep' : 'bg-paper text-muted'
              }`}
              onClick={() => onToggleWeekFocus(!task.week_focus)}
            >
              {task.week_focus ? 'I veckans fokus' : 'Lägg i veckan'}
            </button>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={startEdit}>
                Redigera
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmDelete(true)
                  onClearConfirmError?.()
                }}
              >
                Ta bort
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              const check = validateTaskTitle(draft.title)
              if (!check.valid) {
                setLocalError(check.error ?? 'Aktiviteten behöver en titel.')
                return
              }
              setLocalError(null)
              onClearFormError?.()
              setConfirmSave(true)
              onClearConfirmError?.()
            }}
          >
            <Field label="Aktivitet / Titel">
              <input
                className={fieldClass}
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                required
              />
            </Field>
            <Field label="Beskrivning / anteckning">
              <textarea
                className={`${fieldClass} min-h-24 resize-y`}
                value={draft.notes}
                onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Valfri beskrivning eller anteckning i fritext…"
              />
            </Field>
            <Field label="Datum" hint="Valfritt.">
              <input
                className={fieldClass}
                type="date"
                value={draft.dueDate}
                onChange={(event) => setDraft((current) => ({ ...current, dueDate: event.target.value }))}
              />
            </Field>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">Spara ändringar</Button>
              <Button type="button" variant="secondary" onClick={requestCancelEdit}>
                Avbryt
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {confirmSave ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för aktiviteten “${draft.title.trim() || task.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSave(false)}
          onConfirm={() => {
            void onSave(draft).then((ok) => {
              if (!ok) return
              setConfirmSave(false)
              setBaseline(draft)
              setMode('view')
            })
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Ta bort aktiviteten?"
          description={`Är du säker på att du vill ta bort aktiviteten “${task.title}”? Det går inte att ångra.`}
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            void onDelete().then((ok) => {
              if (!ok) return
              setConfirmDelete(false)
            })
          }}
        />
      ) : null}

      {unsavedIntent ? (
        <UnsavedChangesDialog
          busy={blocked}
          error={unsavedError}
          onSave={() => void saveFromUnsaved()}
          onDiscard={() => {
            if (blocked) return
            const intent = unsavedIntent
            setUnsavedIntent(null)
            if (intent === 'cancel-edit') leaveEdit()
            else closeFully()
          }}
          onContinue={() => {
            if (blocked) return
            setUnsavedIntent(null)
            setUnsavedError(null)
          }}
        />
      ) : null}
    </>
  )
}
