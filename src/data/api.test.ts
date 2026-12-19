import { describe, expect, it, vi } from 'vitest'
import type { NeonClient } from '../lib/neon'
import { classifyAccess, insertTask, loadBoard, parseTask, updateTask } from './api'

const baseRow = {
  id: 'task-1',
  goal_id: 'goal-1',
  milestone_id: null,
  user_id: 'user-1',
  title: 'Ring banken',
  completed: false,
  week_focus: true,
  due_date: '2026-12-20',
  sort_order: 1,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

describe('parseTask notes', () => {
  it('maps notes when the column is present', () => {
    const [task] = parseTask({ ...baseRow, notes: 'Första raden\nAndra raden' })
    expect(task?.notes).toBe('Första raden\nAndra raden')
  })

  it('falls back to empty string when notes is missing', () => {
    const [task] = parseTask(baseRow)
    expect(task?.notes).toBe('')
  })

  it('falls back to empty string when notes is null', () => {
    const [task] = parseTask({ ...baseRow, notes: null })
    expect(task?.notes).toBe('')
  })

  it('preserves internal newlines and does not trim the body', () => {
    const [task] = parseTask({ ...baseRow, notes: '  behåll mellanslag\noch radbrytning  ' })
    expect(task?.notes).toBe('  behåll mellanslag\noch radbrytning  ')
  })
})

describe('insertTask notes', () => {
  it('includes optional notes in the insert payload', async () => {
    const { client, inserts } = mockTaskClient()
    await insertTask(client, {
      goalId: 'goal-1',
      title: 'Ring banken',
      sortOrder: 2,
      notes: 'Kom ihåg kontonummer',
    })
    expect(inserts).toEqual([
      {
        goal_id: 'goal-1',
        title: 'Ring banken',
        sort_order: 2,
        due_date: null,
        week_focus: false,
        notes: 'Kom ihåg kontonummer',
      },
    ])
  })

  it('defaults notes to an empty string when omitted', async () => {
    const { client, inserts } = mockTaskClient()
    await insertTask(client, {
      goalId: 'goal-1',
      title: 'Ring banken',
      sortOrder: 1,
    })
    expect(inserts[0]?.notes).toBe('')
  })
})

describe('updateTask title', () => {
  it('rejects a blank title after trim', async () => {
    const { client, updates } = mockTaskClient()
    await expect(updateTask(client, 'task-1', { title: '   ' })).rejects.toThrow('Aktiviteten behöver en titel.')
    expect(updates).toEqual([])
  })

  it('trims title before writing', async () => {
    const { client, updates } = mockTaskClient()
    await updateTask(client, 'task-1', { title: '  Ny titel  ' })
    expect(updates).toEqual([{ id: 'task-1', payload: { title: 'Ny titel' } }])
  })

  it('allows patches without title', async () => {
    const { client, updates } = mockTaskClient()
    await updateTask(client, 'task-1', { completed: true })
    expect(updates).toEqual([{ id: 'task-1', payload: { completed: true } }])
  })
})

describe('classifyAccess', () => {
  it('returns allowed when the access flag is true', () => {
    expect(classifyAccess({ allowed: true, user_id: 'u1' })).toEqual({ kind: 'allowed', userId: 'u1' })
  })

  it('returns unauthenticated when no user id reached the database', () => {
    expect(classifyAccess({ allowed: false, user_id: undefined })).toEqual({ kind: 'unauthenticated' })
    expect(classifyAccess(null)).toEqual({ kind: 'unauthenticated' })
  })

  it('returns denied for an authenticated user without access', () => {
    expect(classifyAccess({ allowed: false, user_id: 'u1' })).toEqual({ kind: 'denied', userId: 'u1' })
  })
})

describe('loadBoard access flow', () => {
  it('retries current_access once after a forced session fetch when user_id is null', async () => {
    const mock = mockBoardClient({
      accessResponses: [
        { data: [{ allowed: false, user_id: null }], error: null },
        { data: [{ allowed: true, user_id: 'u1' }], error: null },
      ],
    })

    const snapshot = await loadBoard(mock.client)

    expect(mock.accessCalls).toBe(2)
    expect(mock.getSessionCalls).toEqual([{ 'X-Force-Fetch': 'true' }])
    expect(mock.tableCalls.sort()).toEqual(['goals', 'milestones', 'projects', 'tasks'])
    expect(snapshot.access).toEqual({ kind: 'allowed', userId: 'u1' })
    expect(snapshot.goals).toHaveLength(1)
  })

  it('returns unauthenticated without fetching board tables when retry still has no user', async () => {
    const mock = mockBoardClient({
      accessResponses: [
        { data: [{ allowed: false }], error: null },
        { data: [{ allowed: false }], error: null },
      ],
    })

    const snapshot = await loadBoard(mock.client)

    expect(mock.accessCalls).toBe(2)
    expect(mock.getSessionCalls).toHaveLength(1)
    expect(mock.tableCalls).toEqual([])
    expect(snapshot.access).toEqual({ kind: 'unauthenticated' })
  })

  it('returns denied without fetching board tables for a known user without access', async () => {
    const mock = mockBoardClient({
      accessResponses: [{ data: [{ allowed: false, user_id: 'blocked' }], error: null }],
    })

    const snapshot = await loadBoard(mock.client)

    expect(mock.accessCalls).toBe(1)
    expect(mock.getSessionCalls).toEqual([])
    expect(mock.tableCalls).toEqual([])
    expect(snapshot.access).toEqual({ kind: 'denied', userId: 'blocked' })
  })

  it('checks current_access before loading board tables when allowed', async () => {
    const order: string[] = []
    const { client } = mockBoardClient({
      accessResponses: [{ data: [{ allowed: true, user_id: 'u1' }], error: null }],
      onAccess: () => order.push('access'),
      onTable: (table) => order.push(table),
    })

    await loadBoard(client)

    expect(order[0]).toBe('access')
    expect(order.slice(1).sort()).toEqual(['goals', 'milestones', 'projects', 'tasks'])
  })
})

function mockTaskClient() {
  const inserts: Record<string, unknown>[] = []
  const updates: { id: string; payload: Record<string, unknown> }[] = []

  const client = {
    from(table: string) {
      if (table !== 'tasks') throw new Error(`Unexpected table ${table}`)
      return {
        insert(payload: Record<string, unknown>) {
          inserts.push(payload)
          return Promise.resolve({ data: [{ id: 'task-1' }], error: null })
        },
        update(payload: Record<string, unknown>) {
          return {
            eq(_column: string, id: string) {
              return {
                select(_columns: string) {
                  updates.push({ id, payload })
                  return Promise.resolve({ data: [{ id }], error: null })
                },
              }
            },
          }
        },
      }
    },
  } as unknown as NeonClient

  return { client, inserts, updates }
}

function mockBoardClient(options: {
  accessResponses: { data: unknown; error: null | { message?: string; code?: string } }[]
  onAccess?: () => void
  onTable?: (table: string) => void
}) {
  let accessCalls = 0
  const getSessionCalls: Record<string, string>[] = []
  const tableCalls: string[] = []
  const responses = [...options.accessResponses]

  const emptyQuery = {
    select() {
      return this
    },
    order() {
      return Promise.resolve({ data: [], error: null })
    },
  }

  const client = {
    auth: {
      getSession: vi.fn(async (args?: { fetchOptions?: { headers?: Record<string, string> } }) => {
        getSessionCalls.push(args?.fetchOptions?.headers ?? {})
        return { data: { session: {}, user: { id: 'u1' } }, error: null }
      }),
    },
    rpc(name: string) {
      if (name !== 'current_access') throw new Error(`Unexpected rpc ${name}`)
      options.onAccess?.()
      accessCalls += 1
      const next = responses.shift()
      if (!next) throw new Error('No access response left')
      return Promise.resolve(next)
    },
    from(table: string) {
      options.onTable?.(table)
      tableCalls.push(table)
      if (table === 'goals') {
        return {
          select() {
            return this
          },
          order() {
            return Promise.resolve({
              data: [
                {
                  id: 'goal-1',
                  user_id: 'u1',
                  title: 'Mål',
                  description: '',
                  category: 'ovrigt',
                  why_important: '',
                  start_date: null,
                  target_date: null,
                  status: 'active',
                  created_at: '2026-12-01T00:00:00Z',
                  updated_at: '2026-12-01T00:00:00Z',
                },
              ],
              error: null,
            })
          },
        }
      }
      return emptyQuery
    },
  } as unknown as NeonClient

  return {
    client,
    get accessCalls() {
      return accessCalls
    },
    getSessionCalls,
    tableCalls,
  }
}
