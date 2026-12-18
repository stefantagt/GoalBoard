import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { GoalFields, goalToDraft } from '../components/forms'
import { GoalProgress } from '../components/GoalProgress'
import { Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorNote, PageHeader, StatusBadge, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { categoryLabel, goalCategories, goalStatusLabel } from '../lib/labels'
import { milestonesFor, tasksFor, visibleGoals } from '../lib/select'
import { emptyGoalDraft, type Goal, type GoalCategory, type GoalDraft } from '../lib/types'
import { formatDate } from '../lib/dates'
import { parseGoalStatusParam } from '../lib/urls'

export function GoalsPage() {
  usePageTitle('Mål')
  const board = useBoard()
  const [params, setParams] = useSearchParams()
  const [category, setCategory] = useState<GoalCategory | 'alla'>('alla')
  const [showArchived, setShowArchived] = useState(false)
  const [draft, setDraft] = useState<GoalDraft>(emptyGoalDraft)
  const [editing, setEditing] = useState<Goal | null>(null)
  const [editDraft, setEditDraft] = useState<GoalDraft | null>(null)
  const [confirmSave, setConfirmSave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Goal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const open = params.get('ny') === '1'
  const statusFilter = parseGoalStatusParam(params.get('status'))
  const goals = board.snapshot?.goals ?? []
  const visible = useMemo(
    () => visibleGoals(goals, category, showArchived, statusFilter),
    [goals, category, showArchived, statusFilter],
  )

  function close() {
    params.delete('ny')
    setParams(params, { replace: true })
    setDraft(emptyGoalDraft())
    setError(null)
  }

  async function onCreate() {
    setPending(true)
    setError(null)
    try {
      await board.createGoal(draft)
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara målet.')
    } finally {
      setPending(false)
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

  function openEdit(goal: Goal) {
    setEditing(goal)
    setEditDraft(goalToDraft(goal))
    setConfirmSave(false)
    setConfirmError(null)
    setError(null)
  }

  return (
    <div>
      <PageHeader
        title="Mål"
        lede="Formulera vad du vill åstadkomma och öppna ett mål för att arbeta med delmål och aktiviteter."
        action={<Button onClick={() => setParams({ ny: '1' })}>Nytt mål</Button>}
      />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <FilterChip active={category === 'alla'} onClick={() => setCategory('alla')}>Alla</FilterChip>
        {goalCategories.map((item) => (
          <FilterChip key={item.value} active={category === item.value} onClick={() => setCategory(item.value)}>
            {item.label}
          </FilterChip>
        ))}
      </div>

      <label className="mb-5 flex min-h-11 items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
        Visa arkiverade
      </label>

      {category === 'egna_projekt' || category === 'alla' ? (
        <Link to="/projekt" className="mb-4 block rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted hover:border-sage hover:text-ink">
          Vibecoding-projekt finns under <span className="font-medium text-sage">Mina projekt</span>.
        </Link>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          title={goals.length === 0 ? 'Inga mål ännu' : 'Inget mål i det här urvalet'}
          body={goals.length === 0 ? 'Skapa ditt första mål. Kategori, datum och varför kan fyllas i direkt.' : 'Prova ett annat filter eller skapa ett nytt mål.'}
          action={<Button onClick={() => setParams({ ny: '1' })}>Skapa mål</Button>}
        />
      ) : (
        <div className="grid gap-3">
          {visible.map((goal) => {
            return (
              <Card key={goal.id} className="transition hover:border-sage/40">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/mal/${goal.id}`} className="min-w-0 flex-1">
                    <p className="text-xs text-muted">{categoryLabel(goal.category)}</p>
                    <h2 className="mt-1 text-lg font-medium">{goal.title}</h2>
                  </Link>
                  <StatusBadge status={goal.status} label={goalStatusLabel(goal.status)} />
                </div>
                {goal.description ? (
                  <Link to={`/mal/${goal.id}`} className="mt-3 block">
                    <p className="line-clamp-2 text-sm leading-6 text-muted">{goal.description}</p>
                  </Link>
                ) : null}
                <div className="mt-4">
                  <Link to={`/mal/${goal.id}`} className="block">
                    <GoalProgress
                      milestones={milestonesFor(board.snapshot?.milestones ?? [], goal.id)}
                      tasks={tasksFor(board.snapshot?.tasks ?? [], goal.id)}
                      status={goal.status}
                      compact
                    />
                    <p className="mt-2 text-xs text-muted">Måldatum {formatDate(goal.target_date)}</p>
                  </Link>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="secondary" className="min-h-10 px-3 text-xs" onClick={() => openEdit(goal)}>
                      Redigera
                    </Button>
                    <Button
                      variant="danger"
                      className="min-h-10 px-3 text-xs"
                      onClick={() => {
                        setConfirmDelete(goal)
                        setConfirmError(null)
                      }}
                    >
                      Ta bort
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {open ? (
        <Dialog title="Nytt mål" onClose={close}>
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              void onCreate()
            }}
          >
            <GoalFields draft={draft} onChange={setDraft} />
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit" disabled={pending}>{pending ? 'Sparar…' : 'Spara mål'}</Button>
          </form>
        </Dialog>
      ) : null}

      {editing && editDraft ? (
        <Dialog
          title="Redigera mål"
          onClose={() => {
            if (busy) return
            setEditing(null)
            setEditDraft(null)
            setConfirmSave(false)
          }}
        >
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              if (!editDraft.title.trim()) {
                setError('Målet behöver en titel.')
                return
              }
              setError(null)
              setConfirmSave(true)
              setConfirmError(null)
            }}
          >
            <GoalFields draft={editDraft} onChange={setEditDraft} />
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit">Spara ändringar</Button>
          </form>
        </Dialog>
      ) : null}

      {confirmSave && editing && editDraft ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för målet “${editDraft.title.trim() || editing.title}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSave(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.saveGoal(editing.id, editDraft)
              setConfirmSave(false)
              setEditing(null)
              setEditDraft(null)
            })
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Ta bort målet?"
          description={`Är du säker på att du vill ta bort målet “${confirmDelete.title}”? Delmål och aktiviteter som hör till målet tas också bort. Det går inte att ångra.`}
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeGoal(confirmDelete.id)
              setConfirmDelete(null)
            })
          }}
        />
      ) : null}
    </div>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-2 text-sm font-medium ${active ? 'bg-ink text-white' : 'bg-card text-muted ring-1 ring-line'}`}
    >
      {children}
    </button>
  )
}
