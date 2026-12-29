import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { DeadlineBadge } from '../components/DeadlineBadge'
import { GoalFields } from '../components/forms'
import { GoalProgress } from '../components/GoalProgress'
import { Button, Dialog, EmptyState, ErrorNote, PageHeader, StatusBadge, UnsavedChangesDialog, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { getDeadlineInfo } from '../lib/deadlineStatus'
import { categoryLabel, goalCategories, goalStatusLabel } from '../lib/labels'
import { hasDraftChanges } from '../lib/draftChanges'
import { milestonesFor, tasksFor, visibleGoals } from '../lib/select'
import { useToday } from '../lib/useToday'
import { emptyGoalDraft, type GoalCategory, type GoalDraft } from '../lib/types'
import { parseGoalStatusParam } from '../lib/urls'
import { validateGoalTitle } from '../lib/titleValidation'

export function GoalsPage() {
  usePageTitle('Mål')
  const today = useToday()
  const board = useBoard()
  const [params, setParams] = useSearchParams()
  const [category, setCategory] = useState<GoalCategory | 'alla'>('alla')
  const [showArchived, setShowArchived] = useState(false)
  const [draft, setDraft] = useState<GoalDraft>(emptyGoalDraft)
  const [baseline] = useState<GoalDraft>(() => emptyGoalDraft())
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [unsavedOpen, setUnsavedOpen] = useState(false)
  const [unsavedError, setUnsavedError] = useState<string | null>(null)
  const open = params.get('ny') === '1'
  const statusFilter = parseGoalStatusParam(params.get('status'))
  const goals = board.snapshot?.goals ?? []
  const visible = useMemo(
    () => visibleGoals(goals, category, showArchived, statusFilter),
    [goals, category, showArchived, statusFilter],
  )
  const dirty = hasDraftChanges(draft, baseline)

  function close() {
    params.delete('ny')
    setParams(params, { replace: true })
    setDraft(emptyGoalDraft())
    setError(null)
    setUnsavedOpen(false)
    setUnsavedError(null)
  }

  function requestClose() {
    if (pending) return
    if (dirty) {
      setUnsavedError(null)
      setUnsavedOpen(true)
      return
    }
    close()
  }

  async function onCreate(): Promise<boolean> {
    const check = validateGoalTitle(draft.title)
    if (!check.valid) {
      setError(check.error ?? 'Målet behöver en titel.')
      return false
    }
    setPending(true)
    setError(null)
    try {
      await board.createGoal(draft)
      close()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara målet.')
      return false
    } finally {
      setPending(false)
    }
  }

  async function saveFromUnsaved() {
    setUnsavedError(null)
    const ok = await onCreate()
    if (!ok) setUnsavedOpen(false)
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
            const deadline = getDeadlineInfo(goal.target_date, goal.status === 'completed', today)
            return (
              <Link
                key={goal.id}
                to={`/mal/${goal.id}`}
                className={`block rounded-3xl border border-line p-5 shadow-[0_1px_0_rgba(28,25,23,0.03)] transition hover:border-sage/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/40 ${deadline.rowClass || 'bg-card'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs ${deadline.metaTextClass}`}>{categoryLabel(goal.category)}</p>
                    <h2 className="mt-1 text-lg font-medium">{goal.title}</h2>
                  </div>
                  <StatusBadge status={goal.status} label={goalStatusLabel(goal.status)} />
                </div>
                {goal.description ? (
                  <p className={`mt-3 line-clamp-2 text-sm leading-6 ${deadline.metaTextClass}`}>
                    {goal.description}
                  </p>
                ) : null}
                <div className="mt-4">
                  <GoalProgress
                    milestones={milestonesFor(board.snapshot?.milestones ?? [], goal.id)}
                    tasks={tasksFor(board.snapshot?.tasks ?? [], goal.id)}
                    status={goal.status}
                    compact
                  />
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-xs">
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
      )}

      {open ? (
        <Dialog title="Nytt mål" onClose={requestClose}>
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

      {open && unsavedOpen ? (
        <UnsavedChangesDialog
          busy={pending}
          error={unsavedError ?? error}
          onSave={() => void saveFromUnsaved()}
          onDiscard={() => {
            if (pending) return
            close()
          }}
          onContinue={() => {
            if (pending) return
            setUnsavedOpen(false)
            setUnsavedError(null)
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
