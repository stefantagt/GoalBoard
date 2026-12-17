import { describe, expect, it } from 'vitest'
import type { NeonClient } from '../lib/neon'
import { insertTask, parseTask, updateTask } from './api'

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
