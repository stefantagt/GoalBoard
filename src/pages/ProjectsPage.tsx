import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { ProjectFields, projectToDraft } from '../components/forms'
import { LanguageLine, ProjectFacts } from '../components/ProjectFacts'
import { Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorNote, PageHeader, StatusBadge, UnsavedChangesDialog, fieldClass, usePageTitle } from '../components/ui'
import { useBoard } from '../data/BoardProvider'
import { hasDraftChanges } from '../lib/draftChanges'
import { projectStatusLabel, projectStatuses } from '../lib/labels'
import { featureList, formatCount, isoDate, languageParts, parseProjectTable, planImport, type ImportPlan } from '../lib/projectImport'
import { projectCountLabel, sortProjects, type ProjectSort, type ProjectSortKey } from '../lib/projectSort'
import { visibleProjects } from '../lib/select'
import { validateProjectName } from '../lib/titleValidation'
import { safeHttpUrl } from '../lib/urls'
import { emptyProjectDraft, type Goal, type Project, type ProjectDraft, type ProjectStatus } from '../lib/types'

const viewKey = 'goalboard-project-view'
const columnKey = 'goalboard-project-columns'

const optionalColumns = [
  { id: 'goal', label: 'Mål' },
  { id: 'language', label: 'Språk' },
  { id: 'lines', label: 'Rader' },
  { id: 'files', label: 'Filer' },
  { id: 'folders', label: 'Mappar' },
  { id: 'changed', label: 'Senast ändrad' },
  { id: 'features', label: 'Funktioner' },
  { id: 'stack', label: 'Teknikstack' },
  { id: 'github', label: 'GitHub' },
  { id: 'live', label: 'Webb' },
  { id: 'notes', label: 'Anteckningar' },
] as const

type ProjectColumn = (typeof optionalColumns)[number]['id']
type ProjectView = 'cards' | 'list'

export function ProjectsPage() {
  usePageTitle('Mina projekt')
  const board = useBoard()
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState<ProjectStatus | 'alla'>('alla')
  const [view, setView] = useState<ProjectView>(readView)
  const [columns, setColumns] = useState<ProjectColumn[]>(readColumns)
  const [draft, setDraft] = useState<ProjectDraft>(() => ({
    ...emptyProjectDraft(),
    goal_id: params.get('mal') ?? '',
  }))
  const [createBaseline, setCreateBaseline] = useState<ProjectDraft>(() => ({
    ...emptyProjectDraft(),
    goal_id: params.get('mal') ?? '',
  }))
  const [viewing, setViewing] = useState<Project | null>(null)
  const [editing, setEditing] = useState<Project | null>(null)
  const [confirmSave, setConfirmSave] = useState(false)
  const [pendingEditDraft, setPendingEditDraft] = useState<ProjectDraft | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [unsavedCreateOpen, setUnsavedCreateOpen] = useState(false)
  const [unsavedCreateError, setUnsavedCreateError] = useState<string | null>(null)
  const creating = params.get('ny') === '1'
  const linkedGoal = params.get('mal') ?? ''
  const projects = board.snapshot?.projects ?? []
  const goals = board.snapshot?.goals ?? []
  const milestones = board.snapshot?.milestones ?? []
  const tasks = board.snapshot?.tasks ?? []
  const visible = visibleProjects(projects, status)
  const activeColumns = optionalColumns.filter((column) => columns.includes(column.id)).map((column) => column.id)
  const liveViewing = viewing ? projects.find((project) => project.id === viewing.id) ?? viewing : null

  useEffect(() => {
    if (!creating || !linkedGoal) return
    setDraft((current) => ({ ...current, goal_id: linkedGoal }))
    setCreateBaseline((current) => ({ ...current, goal_id: linkedGoal }))
  }, [creating, linkedGoal])

  useEffect(() => {
    try {
      localStorage.setItem(viewKey, view)
    } catch {
      // The view still works when the browser refuses storage.
    }
  }, [view])

  useEffect(() => {
    try {
      localStorage.setItem(columnKey, JSON.stringify(columns))
    } catch {
      // Column choices still apply until the page is reloaded.
    }
  }, [columns])

  function closeCreate() {
    params.delete('ny')
    params.delete('mal')
    setParams(params, { replace: true })
    const empty = emptyProjectDraft()
    setDraft(empty)
    setCreateBaseline(empty)
    setError(null)
    setUnsavedCreateOpen(false)
    setUnsavedCreateError(null)
  }

  function requestCloseCreate() {
    if (pending) return
    if (hasDraftChanges(draft, createBaseline)) {
      setUnsavedCreateError(null)
      setUnsavedCreateOpen(true)
      return
    }
    closeCreate()
  }

  async function createProject(): Promise<boolean> {
    const check = validateProjectName(draft.name)
    if (!check.valid) {
      setError(check.error ?? 'Projektet behöver ett namn.')
      return false
    }
    setPending(true)
    setError(null)
    try {
      await board.createProject(draft)
      closeCreate()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara projektet.')
      return false
    } finally {
      setPending(false)
    }
  }

  function openProject(project: Project) {
    setViewing(project)
    setError(null)
    setConfirmError(null)
  }

  function openEdit(project: Project) {
    setEditing(project)
    setConfirmSave(false)
    setPendingEditDraft(null)
    setError(null)
    setConfirmError(null)
  }

  async function save(action: () => Promise<void>, after: () => void) {
    setPending(true)
    setError(null)
    try {
      await action()
      after()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara projektet.')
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
      setConfirmError(err instanceof Error ? err.message : 'Kunde inte spara projektet.')
      return false
    } finally {
      setBusy(false)
    }
  }

  function toggleColumn(column: ProjectColumn) {
    setColumns((current) => (current.includes(column) ? current.filter((item) => item !== column) : [...current, column]))
  }

  function setAllColumns(selected: boolean) {
    setColumns(selected ? optionalColumns.map((column) => column.id) : [])
  }

  return (
    <div>
      <PageHeader
        title="Mina projekt"
        lede="Växla mellan kort och lista. Importera en tabell, eller lägg till ett projekt för hand."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => { setError(null); setImportOpen(true) }}>Importera</Button>
            <Button onClick={() => setParams({ ny: '1' })}>Nytt projekt</Button>
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Filter active={status === 'alla'} onClick={() => setStatus('alla')}>Alla</Filter>
          {projectStatuses.map((item) => (
            <Filter key={item.value} active={status === item.value} onClick={() => setStatus(item.value)}>{item.label}</Filter>
          ))}
        </div>
        <div className="flex gap-2">
          <Filter active={view === 'cards'} onClick={() => setView('cards')}>Kort</Filter>
          <Filter active={view === 'list'} onClick={() => setView('list')}>Lista</Filter>
          {view === 'list' ? <ColumnPicker columns={columns} onToggle={toggleColumn} onSetAll={setAllColumns} /> : null}
        </div>
      </div>

      {view === 'list' && projects.length > 0 ? (
        <p className="mb-3 text-sm text-muted">{projectCountLabel(visible.length, projects.length)}</p>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          title={projects.length === 0 ? 'Inga projekt ännu' : 'Inget projekt i det här urvalet'}
          body="Importera en tabell eller registrera ett projekt med namn, status och de länkar du vill ha nära till hands."
          action={<Button onClick={() => setParams({ ny: '1' })}>Skapa ditt första projekt</Button>}
        />
      ) : view === 'cards' ? (
        <CardList projects={visible} error={error} onOpen={openProject} />
      ) : (
        <ProjectTable
          projects={visible}
          goals={goals}
          columns={activeColumns}
          error={error}
          onOpen={openProject}
        />
      )}

      {creating ? (
        <Dialog title="Nytt projekt" onClose={requestCloseCreate}>
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault()
              void createProject()
            }}
          >
            <ProjectFields draft={draft} goals={goals} onChange={setDraft} />
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit" disabled={pending}>{pending ? 'Sparar…' : 'Spara projekt'}</Button>
          </form>
        </Dialog>
      ) : null}

      {creating && unsavedCreateOpen ? (
        <UnsavedChangesDialog
          busy={pending}
          error={unsavedCreateError ?? error}
          onSave={() => {
            void createProject().then((ok) => {
              if (!ok) setUnsavedCreateOpen(false)
            })
          }}
          onDiscard={() => {
            if (pending) return
            closeCreate()
          }}
          onContinue={() => {
            if (pending) return
            setUnsavedCreateOpen(false)
            setUnsavedCreateError(null)
          }}
        />
      ) : null}

      {liveViewing ? (
        <Dialog
          title={liveViewing.name}
          wide
          onClose={() => {
            if (busy || editing || confirmDelete) return
            setViewing(null)
          }}
        >
          <div className="grid gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={liveViewing.status} label={projectStatusLabel(liveViewing.status)} />
            </div>
            <ProjectFacts
              project={liveViewing}
              goal={goals.find((goal) => goal.id === liveViewing.goal_id) ?? null}
              milestones={milestones}
              tasks={tasks}
              showDescription
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => openEdit(liveViewing)}>
                Redigera
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmDelete(liveViewing)
                  setConfirmError(null)
                }}
              >
                Ta bort
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {editing ? (
        <EditProjectDialog
          project={editing}
          goals={goals}
          busy={busy}
          formError={error}
          onClearFormError={() => setError(null)}
          onClearConfirmError={() => setConfirmError(null)}
          onClose={() => {
            if (busy) return
            setEditing(null)
            setConfirmSave(false)
            setPendingEditDraft(null)
            setError(null)
          }}
          onRequestConfirmSave={(next) => {
            const check = validateProjectName(next.name)
            if (!check.valid) {
              setError(check.error ?? 'Projektet behöver ett namn.')
              return
            }
            setError(null)
            setPendingEditDraft(next)
            setConfirmSave(true)
            setConfirmError(null)
          }}
          onSaveDirect={async (next) => {
            const check = validateProjectName(next.name)
            if (!check.valid) {
              return { ok: false, validation: true, error: check.error ?? 'Projektet behöver ett namn.' }
            }
            const ok = await runConfirm(async () => {
              await board.saveProject(editing.id, next)
            })
            if (!ok) {
              setError('Kunde inte spara projektet.')
              return { ok: false, error: 'Kunde inte spara projektet.' }
            }
            setConfirmSave(false)
            setPendingEditDraft(null)
            setEditing(null)
            setError(null)
            return { ok: true }
          }}
        />
      ) : null}

      {confirmSave && editing && pendingEditDraft ? (
        <ConfirmDialog
          title="Spara ändringar?"
          description={`Är du säker på att du vill spara ändringarna för projektet “${pendingEditDraft.name.trim() || editing.name}”?`}
          confirmLabel="Spara"
          variant="primary"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmSave(false)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.saveProject(editing.id, pendingEditDraft)
              setConfirmSave(false)
              setPendingEditDraft(null)
              setEditing(null)
            })
          }}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title="Ta bort projektet?"
          description={`Är du säker på att du vill ta bort projektet “${confirmDelete.name}”? Det går inte att ångra.`}
          confirmLabel="Ta bort"
          variant="danger"
          busy={busy}
          error={confirmError}
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => {
            void runConfirm(async () => {
              await board.removeProject(confirmDelete.id)
              setConfirmDelete(null)
              setViewing(null)
            })
          }}
        />
      ) : null}

      {importOpen ? (
        <ImportDialog
          projects={projects}
          pending={pending}
          saveError={error}
          onClose={() => setImportOpen(false)}
          onImport={(text) => void save(() => board.importProjects(text), () => setImportOpen(false))}
        />
      ) : null}
    </div>
  )
}

function CardList({
  projects,
  error,
  onOpen,
}: {
  projects: Project[]
  error: string | null
  onOpen: (project: Project) => void
}) {
  return (
    <div className="grid gap-3">
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {projects.map((project) => {
        const stack = project.tech_stack.split(',').map((item) => item.trim()).filter(Boolean)
        return (
          <Card key={project.id} className="transition hover:border-sage/40">
            <button
              type="button"
              className="-m-1 flex w-[calc(100%+0.5rem)] items-start justify-between gap-3 rounded-2xl p-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/30"
              onClick={() => onOpen(project)}
            >
              <span className="min-w-0">
                <span className="block text-lg font-medium">{project.name}</span>
                <span className="mt-1 block text-sm text-muted">{project.description || 'Ingen beskrivning'}</span>
                {stack.length > 0 ? (
                  <span className="mt-3 flex flex-wrap gap-2">
                    {stack.map((item) => (
                      <span key={item} className="rounded-full bg-paper px-2.5 py-1 text-xs text-muted">{item}</span>
                    ))}
                  </span>
                ) : null}
              </span>
              <StatusBadge status={project.status} label={projectStatusLabel(project.status)} />
            </button>
          </Card>
        )
      })}
    </div>
  )
}

function ProjectTable({
  projects,
  goals,
  columns,
  error,
  onOpen,
}: {
  projects: Project[]
  goals: Goal[]
  columns: ProjectColumn[]
  error: string | null
  onOpen: (project: Project) => void
}) {
  const [sort, setSort] = useState<ProjectSort>({ key: 'name', direction: 'asc' })
  const sortKeys = useMemo(() => new Set<ProjectSortKey>(['name', 'description', 'status', ...columns]), [columns])
  const activeSort = sortKeys.has(sort.key) ? sort : { key: 'name' as const, direction: sort.direction }
  const sorted = useMemo(() => sortProjects(projects, goals, activeSort), [projects, goals, activeSort])

  function chooseSort(key: ProjectSortKey) {
    setSort((current) => (current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }))
  }

  return (
    <div>
      {error ? <div className="mb-3"><ErrorNote>{error}</ErrorNote></div> : null}
      <div className="mb-3 flex gap-2 md:hidden">
        <select className={fieldClass} aria-label="Sortera listan" value={activeSort.key} onChange={(event) => chooseSort(event.target.value as ProjectSortKey)}>
          <option value="name">Namn</option>
          <option value="description">Beskrivning</option>
          <option value="status">Status</option>
          {columns.map((column) => (
            <option key={column} value={column}>{columnLabel(column)}</option>
          ))}
        </select>
        <Button variant="secondary" onClick={() => chooseSort(activeSort.key)}>{activeSort.direction === 'asc' ? 'Stigande' : 'Fallande'}</Button>
      </div>
      <div className="hidden overflow-x-auto rounded-3xl border border-line bg-card md:block">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead className="border-b border-line text-xs tracking-[0.14em] text-muted uppercase">
            <tr>
              <th className="w-12 px-4 py-3 font-medium">Nr</th>
              <SortHeader label="Namn" column="name" sort={activeSort} onSort={chooseSort} />
              <SortHeader label="Beskrivning" column="description" sort={activeSort} onSort={chooseSort} />
              <SortHeader label="Status" column="status" sort={activeSort} onSort={chooseSort} />
              {columns.map((column) => (
                <SortHeader key={column} label={columnLabel(column)} column={column} sort={activeSort} onSort={chooseSort} />
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((project, index) => {
              const linkedGoal = goalTitle(goals, project)
              return (
                <tr key={project.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-3 align-top text-muted tabular-nums">{index + 1}</td>
                  <td className="px-4 py-3 align-top">
                    <button type="button" className="text-left font-medium hover:text-sage" onClick={() => onOpen(project)}>
                      {project.name}
                    </button>
                  </td>
                  <td className="max-w-md px-4 py-3 align-top text-muted">
                    <button type="button" className="line-clamp-2 text-left hover:text-ink" onClick={() => onOpen(project)}>
                      {project.description || 'Ingen beskrivning'}
                    </button>
                  </td>
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <StatusBadge status={project.status} label={projectStatusLabel(project.status)} />
                  </td>
                  {columns.map((column) => (
                    <td key={column} className={`max-w-56 px-4 py-3 align-top text-muted ${column === 'notes' || column === 'stack' ? '' : 'whitespace-nowrap'}`}>
                      <ColumnValue project={project} column={column} goalTitle={linkedGoal} />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:hidden">
        {sorted.map((project, index) => {
          const linkedGoal = goalTitle(goals, project)
          return (
            <Card key={project.id} className="p-4">
              <button
                type="button"
                className="flex w-full gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/30"
                onClick={() => onOpen(project)}
              >
                <span className="pt-1 text-xs text-muted tabular-nums">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <span className="block text-lg font-medium">{project.name}</span>
                      <span className="mt-1 block line-clamp-2 text-sm text-muted">{project.description || 'Ingen beskrivning'}</span>
                    </span>
                    <StatusBadge status={project.status} label={projectStatusLabel(project.status)} />
                  </span>
                  <MobileMeta project={project} columns={columns} goalTitle={linkedGoal} />
                </span>
              </button>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

function SortHeader({
  label,
  column,
  sort,
  onSort,
}: {
  label: string
  column: ProjectSortKey
  sort: ProjectSort
  onSort: (column: ProjectSortKey) => void
}) {
  const active = sort.key === column
  return (
    <th className="px-4 py-3 font-medium whitespace-nowrap" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="inline-flex items-center gap-1" onClick={() => onSort(column)}>
        {label}
        {active ? sort.direction === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" /> : null}
      </button>
    </th>
  )
}

function MobileMeta({ project, columns, goalTitle: linkedGoal }: { project: Project; columns: ProjectColumn[]; goalTitle: string | null }) {
  const text = columns
    .filter((column) => column !== 'language')
    .map((column) => columnText(project, column, linkedGoal))
    .filter(Boolean)
    .join(' · ')
  const hasLanguage = columns.includes('language') && languageParts(project.primary_language, project.languages).head
  if (!hasLanguage && !text) return null
  return (
    <div className="mt-2 text-xs text-muted">
      {hasLanguage ? <LanguageLine primary={project.primary_language} languages={project.languages} limit={2} /> : null}
      {text ? <p className="truncate">{text}</p> : null}
    </div>
  )
}

function ImportDialog({
  projects,
  pending,
  saveError,
  onClose,
  onImport,
}: {
  projects: Project[]
  pending: boolean
  saveError: string | null
  onClose: () => void
  onImport: (text: string) => void
}) {
  const [text, setText] = useState('')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [error, setError] = useState<string | null>(null)

  function preview() {
    try {
      const next = planImport(projects.map((project) => ({ id: project.id, name: project.name })), parseProjectTable(text))
      if (next.create.length === 0 && next.update.length === 0) {
        setPlan(null)
        setError('Ingen rad att importera.')
        return
      }
      setPlan(next)
      setError(null)
    } catch (err) {
      setPlan(null)
      setError(err instanceof Error ? err.message : 'Tabellen kunde inte läsas.')
    }
  }

  const rows = plan ? [...plan.create.map((project) => ({ project, action: 'Ny' })), ...plan.update.map((item) => ({ project: item.project, action: 'Uppdateras' }))] : []

  return (
    <Dialog title="Importera projekt" wide onClose={onClose}>
      <div className="grid gap-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Tabell</span>
          <textarea
            className="min-h-36 w-full resize-y rounded-xl border border-line bg-card px-3 py-2.5 text-sm text-ink outline-none focus:border-sage focus:ring-2 focus:ring-sage/20"
            value={text}
            placeholder="Klistra in tabellen med rubrikraden Namn och Beskrivning."
            onChange={(event) => {
              setText(event.target.value)
              setPlan(null)
              setError(null)
            }}
          />
        </label>
        <p className="text-xs leading-5 text-muted">
          Nya projekt får status Idé. Ett befintligt namn uppdaterar beskrivning, språk, omfattning och funktioner. En tom beskrivning skriver inte över text som redan finns. Status, länkar, anteckningar och kopplat mål lämnas orörda.
        </p>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        {saveError ? <ErrorNote>{saveError}</ErrorNote> : null}
        {plan ? (
          <div className="max-h-64 overflow-auto rounded-2xl border border-line">
            <p className="border-b border-line px-3 py-2 text-sm">{plan.create.length} nya, {plan.update.length} uppdateras</p>
            <ul>
              {rows.map((row) => (
                <li key={`${row.action}-${row.project.name}`} className="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2 text-sm last:border-b-0">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.project.name}</span>
                    <span className="block truncate text-xs text-muted">{row.project.primaryLanguage || 'Inget språk'} · {formatCount(row.project.lineCount) || '–'} rader</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{row.action}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {plan ? (
          <Button disabled={pending} onClick={() => onImport(text)}>{pending ? 'Importerar…' : 'Lägg in projekten'}</Button>
        ) : (
          <Button variant="secondary" onClick={preview}>Visa förhandsvisning</Button>
        )}
      </div>
    </Dialog>
  )
}

function ColumnPicker({
  columns,
  onToggle,
  onSetAll,
}: {
  columns: ProjectColumn[]
  onToggle: (column: ProjectColumn) => void
  onSetAll: (selected: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const allSelected = columns.length === optionalColumns.length

  useEffect(() => {
    if (!open) return
    function closeOnOutside(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    return () => document.removeEventListener('pointerdown', closeOnOutside)
  }, [open])

  return (
    <div className="relative" ref={panel}>
      <Filter active={open} onClick={() => setOpen((current) => !current)}>Kolumner</Filter>
      {open ? (
        <div className="absolute right-0 z-20 mt-2 max-h-[70dvh] w-52 overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
          <label className="flex min-h-11 items-center gap-2 border-b border-line px-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={allSelected}
              ref={(node) => {
                if (node) node.indeterminate = columns.length > 0 && !allSelected
              }}
              onChange={() => onSetAll(!allSelected)}
            />
            Alla
          </label>
          {optionalColumns.map((column) => (
            <label key={column.id} className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm">
              <input type="checkbox" checked={columns.includes(column.id)} onChange={() => onToggle(column.id)} />
              {column.label}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function EditProjectDialog({
  project,
  goals,
  busy,
  formError,
  onClose,
  onRequestConfirmSave,
  onSaveDirect,
  onClearFormError,
  onClearConfirmError,
}: {
  project: Project
  goals: { id: string; title: string }[]
  busy: boolean
  formError: string | null
  onClose: () => void
  onRequestConfirmSave: (draft: ProjectDraft) => void
  onSaveDirect: (draft: ProjectDraft) => Promise<{ ok: boolean; error?: string; validation?: boolean }>
  onClearFormError: () => void
  onClearConfirmError: () => void
}) {
  const [draft, setDraft] = useState(() => projectToDraft(project))
  const [baseline] = useState(() => projectToDraft(project))
  const [unsavedIntent, setUnsavedIntent] = useState<'close' | null>(null)
  const [unsavedError, setUnsavedError] = useState<string | null>(null)
  const [savingUnsaved, setSavingUnsaved] = useState(false)
  const dirty = hasDraftChanges(draft, baseline)
  const blocked = busy || savingUnsaved
  const error = formError

  function requestClose() {
    if (blocked) return
    if (unsavedIntent) return
    if (dirty) {
      setUnsavedError(null)
      setUnsavedIntent('close')
      return
    }
    onClose()
  }

  async function saveFromUnsaved() {
    setSavingUnsaved(true)
    setUnsavedError(null)
    onClearFormError()
    try {
      const result = await onSaveDirect(draft)
      if (!result.ok) {
        if (result.validation) {
          setUnsavedError(result.error ?? 'Projektet behöver ett namn.')
          return
        }
        setUnsavedIntent(null)
        return
      }
      setUnsavedIntent(null)
    } catch (err) {
      setUnsavedError(err instanceof Error ? err.message : 'Kunde inte spara projektet.')
    } finally {
      setSavingUnsaved(false)
    }
  }

  return (
    <>
      <Dialog title="Redigera projekt" onClose={requestClose}>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            onClearConfirmError()
            onRequestConfirmSave(draft)
          }}
        >
          <ProjectFields draft={draft} goals={goals} onChange={setDraft} />
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={blocked}>
              Spara ändringar
            </Button>
            <Button type="button" variant="secondary" disabled={blocked} onClick={requestClose}>
              Avbryt
            </Button>
          </div>
        </form>
      </Dialog>

      {unsavedIntent ? (
        <UnsavedChangesDialog
          busy={blocked}
          error={unsavedError}
          onSave={() => void saveFromUnsaved()}
          onDiscard={() => {
            if (blocked) return
            setUnsavedIntent(null)
            onClose()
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

function Filter({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={`shrink-0 rounded-full px-3 py-2 text-sm font-medium ${active ? 'bg-ink text-white' : 'bg-card text-muted ring-1 ring-line'}`}>
      {children}
    </button>
  )
}

function goalTitle(goals: { id: string; title: string }[], project: Project): string | null {
  return goals.find((goal) => goal.id === project.goal_id)?.title ?? null
}

function columnLabel(column: ProjectColumn): string {
  return optionalColumns.find((item) => item.id === column)?.label ?? column
}

function ColumnValue({ project, column, goalTitle: linkedGoal }: { project: Project; column: ProjectColumn; goalTitle: string | null }) {
  if (column === 'language') return <LanguageLine primary={project.primary_language} languages={project.languages} limit={2} />
  if (column === 'github' || column === 'live') return <ProjectLink value={column === 'github' ? project.github_url : project.live_url} />
  const text = columnText(project, column, linkedGoal)
  if (!text) return null
  if (column === 'notes' || column === 'stack') return <span className="line-clamp-2 whitespace-normal">{text}</span>
  return text
}

function ProjectLink({ value }: { value: string }) {
  const href = safeHttpUrl(value)
  if (!href) return null
  return (
    <a className="block max-w-56 truncate font-medium text-sage" href={href} target="_blank" rel="noreferrer">
      {linkLabel(href)}
    </a>
  )
}

function linkLabel(href: string): string {
  const url = new URL(href)
  return `${url.hostname}${url.pathname.replace(/\/$/, '')}`
}

function columnText(project: Project, column: ProjectColumn, linkedGoal: string | null): string {
  if (column === 'goal') return linkedGoal ?? ''
  if (column === 'lines') return formatCount(project.line_count)
  if (column === 'files') return formatCount(project.file_count)
  if (column === 'folders') return formatCount(project.folder_count)
  if (column === 'changed') return isoDate(project.repo_changed_on)
  if (column === 'stack') return project.tech_stack
  if (column === 'github') return safeHttpUrl(project.github_url) ?? ''
  if (column === 'live') return safeHttpUrl(project.live_url) ?? ''
  if (column === 'notes') return project.notes
  if (column === 'features') {
    const features = featureList(project.features)
    if (features.length === 0) return ''
    return features.length === 1 ? features[0] : `${features.length} funktioner`
  }
  return ''
}

function readView(): ProjectView {
  try {
    return localStorage.getItem(viewKey) === 'list' ? 'list' : 'cards'
  } catch {
    return 'cards'
  }
}

function readColumns(): ProjectColumn[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(columnKey) ?? '[]') as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is ProjectColumn => optionalColumns.some((column) => column.id === item))
  } catch {
    return []
  }
}
