import { forceFetchSession } from '../auth/session'
import { toUserMessage, type ApiError } from '../lib/errors'
import type { NeonClient } from '../lib/neon'
import { createPayload, listField, parseCount, parseProjectTable, planImport, updatePayload } from '../lib/projectImport'
import type { Goal, GoalDraft, Milestone, Project, ProjectDraft, Task } from '../lib/types'
import { normalizeHttpUrl } from '../lib/urls'

export type AccessState =
  | { kind: 'allowed'; userId: string | null }
  | { kind: 'denied'; userId: string }
  | { kind: 'unauthenticated' }
  | { kind: 'unmigrated'; message: string }

export type BoardSnapshot = {
  access: AccessState
  goals: Goal[]
  milestones: Milestone[]
  tasks: Task[]
  projects: Project[]
}

type QueryResult = {
  data: unknown
  error: ApiError | null
}

type AccessRow = { allowed?: boolean; user_id?: string }

export function classifyAccess(accessRow: AccessRow | null): AccessState {
  const allowed = accessRow?.allowed === true
  const userId = typeof accessRow?.user_id === 'string' ? accessRow.user_id : null
  if (allowed) return { kind: 'allowed', userId }
  if (userId === null) return { kind: 'unauthenticated' }
  return { kind: 'denied', userId }
}

export async function loadBoard(client: NeonClient): Promise<BoardSnapshot> {
  const empty = emptyBoard()

  let accessResult = await (client.rpc('current_access') as PromiseLike<QueryResult>)
  if (isMissingSchema(accessResult.error)) {
    return { ...empty, access: { kind: 'unmigrated', message: toUserMessage(accessResult.error) } }
  }
  assertOk(accessResult)

  let access = classifyAccess(firstRow(accessResult.data))
  if (access.kind === 'unauthenticated') {
    await forceFetchSession(client)
    accessResult = await (client.rpc('current_access') as PromiseLike<QueryResult>)
    if (isMissingSchema(accessResult.error)) {
      return { ...empty, access: { kind: 'unmigrated', message: toUserMessage(accessResult.error) } }
    }
    assertOk(accessResult)
    access = classifyAccess(firstRow(accessResult.data))
  }

  if (access.kind !== 'allowed') {
    return { ...empty, access }
  }

  const [goalsResult, milestonesResult, tasksResult, projectsResult] = await Promise.all([
    client.from('goals').select('*').order('updated_at', { ascending: false }) as PromiseLike<QueryResult>,
    client.from('milestones').select('*').order('sort_order', { ascending: true }) as PromiseLike<QueryResult>,
    client.from('tasks').select('*').order('sort_order', { ascending: true }) as PromiseLike<QueryResult>,
    client.from('projects').select('*').order('updated_at', { ascending: false }) as PromiseLike<QueryResult>,
  ])

  if ([goalsResult, milestonesResult, tasksResult, projectsResult].some((result) => isMissingSchema(result.error))) {
    return {
      ...empty,
      access: { kind: 'unmigrated', message: toUserMessage(goalsResult.error ?? milestonesResult.error ?? tasksResult.error ?? projectsResult.error) },
    }
  }

  assertOk(goalsResult)
  assertOk(milestonesResult)
  assertOk(tasksResult)
  assertOk(projectsResult)

  return {
    access,
    goals: asArray(goalsResult.data).flatMap(parseGoal),
    milestones: asArray(milestonesResult.data).flatMap(parseMilestone),
    tasks: asArray(tasksResult.data).flatMap(parseTask),
    projects: asArray(projectsResult.data).flatMap(parseProject),
  }
}

function emptyBoard(): Omit<BoardSnapshot, 'access'> {
  return { goals: [], milestones: [], tasks: [], projects: [] }
}

export async function insertGoal(client: NeonClient, draft: GoalDraft): Promise<void> {
  validateGoalDraft(draft)
  await write(client.from('goals').insert(goalPayload(draft)) as PromiseLike<QueryResult>)
}

export async function updateGoal(client: NeonClient, id: string, draft: GoalDraft): Promise<void> {
  validateGoalDraft(draft)
  await write(client.from('goals').update(goalPayload(draft)).eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function setGoalStatus(client: NeonClient, id: string, status: Goal['status']): Promise<void> {
  await write(client.from('goals').update({ status }).eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function deleteGoal(client: NeonClient, id: string): Promise<void> {
  await write(client.from('goals').delete().eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function insertMilestone(client: NeonClient, goalId: string, title: string, sortOrder: number): Promise<void> {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('Delmålet behöver en titel.')
  await write(client.from('milestones').insert({ goal_id: goalId, title: trimmed, sort_order: sortOrder }) as PromiseLike<QueryResult>)
}

export async function setMilestoneCompleted(client: NeonClient, id: string, completed: boolean): Promise<void> {
  await write(client.from('milestones').update({ completed }).eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function updateMilestone(client: NeonClient, id: string, title: string): Promise<void> {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('Delmålet behöver en titel.')
  await write(client.from('milestones').update({ title: trimmed }).eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function deleteMilestone(client: NeonClient, id: string): Promise<void> {
  await write(client.from('milestones').delete().eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function insertTask(
  client: NeonClient,
  input: { goalId: string; title: string; sortOrder: number; dueDate?: string; weekFocus?: boolean; notes?: string },
): Promise<void> {
  const title = input.title.trim()
  if (!title) throw new Error('Aktiviteten behöver en titel.')
  await write(
    client.from('tasks').insert({
      goal_id: input.goalId,
      title,
      sort_order: input.sortOrder,
      due_date: input.dueDate || null,
      week_focus: input.weekFocus ?? false,
      notes: input.notes ?? '',
    }) as PromiseLike<QueryResult>,
  )
}

export async function updateTask(
  client: NeonClient,
  id: string,
  patch: Partial<Pick<Task, 'title' | 'completed' | 'week_focus' | 'due_date' | 'notes'>>,
): Promise<void> {
  const payload = { ...patch }
  if (payload.title !== undefined) {
    const title = payload.title.trim()
    if (!title) throw new Error('Aktiviteten behöver en titel.')
    payload.title = title
  }
  await write(client.from('tasks').update(payload).eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function deleteTask(client: NeonClient, id: string): Promise<void> {
  await write(client.from('tasks').delete().eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function insertProject(client: NeonClient, draft: ProjectDraft): Promise<void> {
  await write(client.from('projects').insert(projectPayload(draft)) as PromiseLike<QueryResult>)
}

export async function updateProject(client: NeonClient, id: string, draft: ProjectDraft): Promise<void> {
  await write(client.from('projects').update(projectPayload(draft)).eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function deleteProject(client: NeonClient, id: string): Promise<void> {
  await write(client.from('projects').delete().eq('id', id).select('id') as PromiseLike<QueryResult>, true)
}

export async function importProjectTable(client: NeonClient, text: string, existing: { id: string; name: string }[]): Promise<void> {
  const plan = planImport(existing, parseProjectTable(text))
  if (plan.create.length === 0 && plan.update.length === 0) throw new Error('Ingen rad att importera.')
  if (plan.create.length > 0) {
    await write(client.from('projects').insert(plan.create.map(createPayload)) as PromiseLike<QueryResult>)
  }
  for (const item of plan.update) {
    await write(client.from('projects').update(updatePayload(item.project)).eq('id', item.id).select('id') as PromiseLike<QueryResult>, true)
  }
}

function goalPayload(draft: GoalDraft) {
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    category: draft.category,
    why_important: draft.why_important.trim(),
    start_date: draft.start_date || null,
    target_date: draft.target_date || null,
    status: draft.status,
  }
}

function projectPayload(draft: ProjectDraft) {
  const name = draft.name.trim()
  if (!name) throw new Error('Projektet behöver ett namn.')
  return {
    name,
    description: draft.description.trim(),
    status: draft.status,
    tech_stack: draft.tech_stack.trim(),
    github_url: normalizeHttpUrl(draft.github_url),
    live_url: normalizeHttpUrl(draft.live_url),
    notes: draft.notes.trim(),
    primary_language: draft.primary_language.trim().toLowerCase() === 'unknown' ? '' : draft.primary_language.trim(),
    languages: listField(draft.languages),
    line_count: draftCount(draft.line_count, 'Rader'),
    file_count: draftCount(draft.file_count, 'Filer'),
    folder_count: draftCount(draft.folder_count, 'Mappar'),
    repo_changed_on: draft.repo_changed_on.trim() || null,
    features: listField(draft.features),
    goal_id: draft.goal_id || null,
  }
}

function draftCount(value: string, label: string): number | null {
  if (!value.trim()) return null
  const parsed = parseCount(value)
  if (parsed === null) throw new Error(`${label} behöver vara ett antal, till exempel 1500 eller 1,5k.`)
  return parsed
}

function validateGoalDraft(draft: GoalDraft) {
  if (!draft.title.trim()) throw new Error('Målet behöver en titel.')
  if (draft.start_date && draft.target_date && draft.target_date < draft.start_date) {
    throw new Error('Måldatum kan inte ligga före startdatum.')
  }
}

async function write(query: PromiseLike<QueryResult>, requireRow = false) {
  const result = await query
  assertOk(result)
  if (requireRow && asArray(result.data).length === 0) {
    if (import.meta.env.DEV) {
      throw new Error('Inget sparades. Kontrollera att kontot finns i allowed_users.')
    }
    throw new Error('Inget sparades. Kontrollera att kontot har behörighet.')
  }
}

function assertOk(result: QueryResult) {
  if (result.error) throw new Error(toUserMessage(result.error))
}

function isMissingSchema(error: ApiError | null): boolean {
  if (!error) return false
  const message = error.message ?? ''
  return error.code === 'PGRST205' || error.code === 'PGRST202' || /does not exist/i.test(message) || /could not find the function/i.test(message) || /schema cache/i.test(message)
}

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : []
}

function firstRow(data: unknown): AccessRow | null {
  const row = asArray(data)[0]
  return row && typeof row === 'object' ? (row as AccessRow) : null
}

function parseGoal(value: unknown): Goal[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string') return []
  return [
    {
      id: value.id,
      user_id: stringField(value.user_id),
      title: value.title,
      description: stringField(value.description),
      category: isGoalCategory(value.category) ? value.category : 'ovrigt',
      why_important: stringField(value.why_important),
      start_date: nullableString(value.start_date),
      target_date: nullableString(value.target_date),
      status: isGoalStatus(value.status) ? value.status : 'active',
      created_at: stringField(value.created_at),
      updated_at: stringField(value.updated_at),
    },
  ]
}

function parseMilestone(value: unknown): Milestone[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.goal_id !== 'string') return []
  return [
    {
      id: value.id,
      goal_id: value.goal_id,
      user_id: stringField(value.user_id),
      title: stringField(value.title),
      completed: Boolean(value.completed),
      sort_order: numberField(value.sort_order),
      created_at: stringField(value.created_at),
      updated_at: stringField(value.updated_at),
    },
  ]
}

export function parseTask(value: unknown): Task[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.goal_id !== 'string') return []
  return [
    {
      id: value.id,
      goal_id: value.goal_id,
      milestone_id: nullableString(value.milestone_id),
      user_id: stringField(value.user_id),
      title: stringField(value.title),
      completed: Boolean(value.completed),
      week_focus: Boolean(value.week_focus),
      due_date: nullableString(value.due_date),
      // Fallback till '' om kolumnen saknas eller är null (före migration).
      notes: stringField(value.notes),
      sort_order: numberField(value.sort_order),
      created_at: stringField(value.created_at),
      updated_at: stringField(value.updated_at),
    },
  ]
}

function parseProject(value: unknown): Project[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') return []
  return [
    {
      id: value.id,
      user_id: stringField(value.user_id),
      goal_id: nullableString(value.goal_id),
      name: value.name,
      description: stringField(value.description),
      status: isProjectStatus(value.status) ? value.status : 'idea',
      tech_stack: stringField(value.tech_stack),
      github_url: stringField(value.github_url),
      live_url: stringField(value.live_url),
      notes: stringField(value.notes),
      primary_language: stringField(value.primary_language),
      languages: stringField(value.languages),
      line_count: nullableNumber(value.line_count),
      file_count: nullableNumber(value.file_count),
      folder_count: nullableNumber(value.folder_count),
      repo_changed_on: nullableString(value.repo_changed_on),
      features: stringField(value.features),
      created_at: stringField(value.created_at),
      updated_at: stringField(value.updated_at),
    },
  ]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function numberField(value: unknown): number {
  return typeof value === 'number' ? value : 0
}

function nullableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return null
}

function isGoalCategory(value: unknown): value is Goal['category'] {
  return value === 'ekonomi' || value === 'egna_projekt' || value === 'halsa' || value === 'familj' || value === 'ovrigt'
}

function isGoalStatus(value: unknown): value is Goal['status'] {
  return value === 'active' || value === 'paused' || value === 'completed' || value === 'archived'
}

function isProjectStatus(value: unknown): value is Project['status'] {
  return value === 'idea' || value === 'active' || value === 'paused' || value === 'done' || value === 'launched' || value === 'archived'
}
