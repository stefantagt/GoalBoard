import { describe, expect, it } from 'vitest'
import { parseTask } from './api'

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
