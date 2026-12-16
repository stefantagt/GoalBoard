import { StickyNote } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, ErrorNote, fieldClass } from './ui'

type TaskNotesProps = {
  notes: string
  onSave: (notes: string) => Promise<void>
}

export function TaskNotes({ notes, onSave }: TaskNotesProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(notes)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) setDraft(notes)
  }, [notes, open])

  async function save() {
    if (draft === notes) {
      setOpen(false)
      setError(null)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(draft)
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara anteckningen.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-w-0">
      <button
        type="button"
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium ${
          notes || open ? 'bg-sage-soft text-sage-deep' : 'bg-paper text-muted'
        }`}
        onMouseDown={(event) => {
          // Undvik blur→spara följt av att knappen öppnar fältet igen.
          if (open) event.preventDefault()
        }}
        onClick={() => {
          setError(null)
          if (open) {
            setDraft(notes)
            setOpen(false)
            return
          }
          setDraft(notes)
          setOpen(true)
        }}
        aria-expanded={open}
      >
        <StickyNote className="h-3.5 w-3.5" aria-hidden />
        Anteckning
      </button>

      {!open && notes ? (
        <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-muted">{notes}</p>
      ) : null}

      {open ? (
        <div className="mt-2 grid gap-2">
          <textarea
            className={`${fieldClass} min-h-20 resize-y text-sm`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => {
              void save()
            }}
            placeholder="Skriv en anteckning…"
            aria-label="Anteckning"
            disabled={saving}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              className="min-h-10 px-3 text-xs"
              disabled={saving}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void save()}
            >
              Spara
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-3 text-xs"
              disabled={saving}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setDraft(notes)
                setOpen(false)
                setError(null)
              }}
            >
              Avbryt
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-2">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}
    </div>
  )
}
