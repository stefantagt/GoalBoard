import { useEffect, useState } from 'react'
import { hasStringDraftChanges } from '../lib/draftChanges'
import { validateMilestoneTitle } from '../lib/titleValidation'
import type { Milestone } from '../lib/types'
import { Button, ConfirmDialog, Dialog, ErrorNote, Field, UnsavedChangesDialog, fieldClass } from './ui'

/** Compact milestone row: checkbox and clickable text are siblings. */
export function MilestoneRow({
  milestone,
  onToggleCompleted,
  onOpen,
}: {
  milestone: Milestone
  onToggleCompleted: (completed: boolean) => void
  onOpen: () => void
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <input
        type="checkbox"
        className="h-5 w-5 shrink-0"
        checked={milestone.completed}
        onChange={(event) => onToggleCompleted(event.target.checked)}
        aria-label={`Markera ${milestone.title}`}
      />
      <button
        type="button"
        className="min-w-0 flex-1 rounded-xl px-1 py-0.5 text-left transition hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/30"
        onClick={onOpen}
      >
        <span className={`block text-sm ${milestone.completed ? 'text-muted line-through' : ''}`}>
          {milestone.title}
        </span>
      </button>
    </li>
  )
}

export function CreateMilestoneDialog({
  title,
  onChange,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  title: string
  onChange: (title: string) => void
  pending?: boolean
  error?: string | null
  onClose: () => void
  onSubmit: () => Promise<boolean>
}) {
  const [unsavedOpen, setUnsavedOpen] = useState(false)
  const [unsavedError, setUnsavedError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = hasStringDraftChanges(title, '')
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
      setUnsavedError(err instanceof Error ? err.message : 'Kunde inte spara delmålet.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog title="Nytt delmål" onClose={requestClose}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void onSubmit()
          }}
        >
          <Field label="Titel">
            <input
              className={fieldClass}
              value={title}
              onChange={(event) => onChange(event.target.value)}
              placeholder="T.ex. Första utkastet klart"
              required
            />
          </Field>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <Button type="submit" disabled={pending}>
            {pending ? 'Sparar…' : 'Spara delmål'}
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

type MilestoneManageDialogProps = {
  milestone: Milestone
  busy?: boolean
  confirmError?: string | null
  formError?: string | null
  onClose: () => void
  onToggleCompleted: (completed: boolean) => void
  onSave: (title: string) => Promise<boolean>
  onDelete: () => Promise<boolean>
  onClearFormError?: () => void
  onClearConfirmError?: () => void
}

export function MilestoneManageDialog({
  milestone,
  busy = false,
  confirmError = null,
  formError = null,
  onClose,
  onToggleCompleted,
  onSave,
  onDelete,
  onClearFormError,
  onClearConfirmError,
}: MilestoneManageDialogProps) {
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [title, setTitle] = useState(milestone.title)
  const [baseline, setBaseline] = useState(milestone.title)
  const [localError, setLocalError] = useState<string | null>(null)
  const [confirmSave, setConfirmSave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [unsavedIntent, setUnsavedIntent] = useState<'close' | 'cancel-edit' | null>(null)
  const [unsavedError, setUnsavedError] = useState<string | null>(null)
  const [savingUnsaved, setSavingUnsaved] = useState(false)
  const [awaitingSaveError, setAwaitingSaveError] = useState(false)
  const error = localError ?? formError ?? confirmError
  const dirty = mode === 'edit' && hasStringDraftChanges(title, baseline)
  const blocked = busy || savingUnsaved

  useEffect(() => {
    if (!awaitingSaveError) return
    setAwaitingSaveError(false)
    if (!formError && !confirmError) {
      setLocalError('Kunde inte spara delmålet.')
    }
  }, [awaitingSaveError, formError, confirmError])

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
    onClose()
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
    setTitle(milestone.title)
    setBaseline(milestone.title)
    setLocalError(null)
    onClearFormError?.()
    setConfirmSave(false)
    setUnsavedIntent(null)
    setMode('edit')
  }

  async function saveFromUnsaved() {
    const check = validateMilestoneTitle(title)
    if (!check.valid) {
      setUnsavedError(check.error ?? 'Delmålet behöver en titel.')
      return
    }
    setSavingUnsaved(true)
    setUnsavedError(null)
    onClearFormError?.()
    try {
      const ok = await onSave(title)
      if (!ok) {
        setUnsavedIntent(null)
        setAwaitingSaveError(true)
        return
      }
      const intent = unsavedIntent
      setUnsavedIntent(null)
      if (intent === 'cancel-edit') {
        setBaseline(title)
        leaveEdit()
      } else onClose()
    } catch (err) {
      setUnsavedError(err instanceof Error ? err.message : 'Kunde inte spara delmålet.')
    } finally {
      setSavingUnsaved(false)
    }
  }

  return (
    <>
      <Dialog title={mode === 'edit' ? 'Redigera delmål' : 'Delmål'} onClose={requestClose}>
        {mode === 'view' ? (
          <div className="grid gap-5">
            <h3 className={`text-lg font-medium ${milestone.completed ? 'text-muted line-through' : ''}`}>
              {milestone.title}
            </h3>

            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={milestone.completed}
                onChange={(event) => onToggleCompleted(event.target.checked)}
              />
              Markera som klart
            </label>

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
              const check = validateMilestoneTitle(title)
              if (!check.valid) {
                setLocalError(check.error ?? 'Delmålet behöver en titel.')
                return
              }
              setLocalError(null)
              onClearFormError?.()
              setConfirmSave(true)
              onClearConfirmError?.()
            }}
          >
            <Field label="Titel">
              <input
                className={fieldClass}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                autoFocus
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
          description={`Är du säker på att du vill spara ändringarna för delmålet “${title.trim() || milestone.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSave(false)}
          onConfirm={() => {
            void onSave(title).then((ok) => {
              if (!ok) return
              setConfirmSave(false)
              setBaseline(title)
              setMode('view')
            })
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Ta bort delmålet?"
          description={`Är du säker på att du vill ta bort delmålet “${milestone.title}”? Det går inte att ångra.`}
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
            else onClose()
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
