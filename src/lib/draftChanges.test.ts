import { describe, expect, it } from 'vitest'
import { emptyGoalDraft, emptyProjectDraft } from './types'
import { hasDraftChanges, hasStringDraftChanges } from './draftChanges'

const emptyTaskDraft = () => ({ title: '', notes: '', dueDate: '' })

describe('hasDraftChanges', () => {
  it('returns false when draft equals initial (unchanged edit)', () => {
    const initial = emptyGoalDraft()
    expect(hasDraftChanges(initial, emptyGoalDraft())).toBe(false)
  })

  it('returns true when a field changed', () => {
    const initial = emptyGoalDraft()
    const current = { ...initial, title: 'Nytt mål' }
    expect(hasDraftChanges(current, initial)).toBe(true)
  })

  it('returns false when a field was changed then restored', () => {
    const initial = emptyGoalDraft()
    let current = { ...initial, title: 'Tillfälligt' }
    current = { ...current, title: '' }
    expect(hasDraftChanges(current, initial)).toBe(false)
  })

  it('detects filled create-form vs empty baseline', () => {
    const initial = emptyTaskDraft()
    expect(hasDraftChanges(initial, emptyTaskDraft())).toBe(false)
    expect(hasDraftChanges({ ...initial, title: 'Ring' }, initial)).toBe(true)
    expect(hasDraftChanges({ ...initial, notes: 'Anteckning' }, initial)).toBe(true)
    expect(hasDraftChanges({ ...initial, dueDate: '2026-04-01' }, initial)).toBe(true)
  })

  it('compares project drafts including optional inventory fields', () => {
    const initial = emptyProjectDraft()
    expect(hasDraftChanges({ ...initial, name: 'App' }, initial)).toBe(true)
    expect(hasDraftChanges({ ...initial, goal_id: 'g1' }, initial)).toBe(true)
    expect(hasDraftChanges({ ...initial, line_count: '10' }, initial)).toBe(true)
    const withGoal = { ...emptyProjectDraft(), goal_id: 'g1' }
    expect(hasDraftChanges(withGoal, withGoal)).toBe(false)
  })

  it('treats status/category changes as dirty', () => {
    const initial = emptyGoalDraft()
    expect(hasDraftChanges({ ...initial, status: 'paused' }, initial)).toBe(true)
    expect(hasDraftChanges({ ...initial, category: 'halsa' }, initial)).toBe(true)
  })
})

describe('hasStringDraftChanges', () => {
  it('returns false for identical milestone titles', () => {
    expect(hasStringDraftChanges('Första utkastet', 'Första utkastet')).toBe(false)
  })

  it('returns true when create title is filled', () => {
    expect(hasStringDraftChanges('Nytt delmål', '')).toBe(true)
  })

  it('returns false when edited title is restored', () => {
    expect(hasStringDraftChanges('Original', 'Original')).toBe(false)
    expect(hasStringDraftChanges('Ändrad', 'Original')).toBe(true)
  })
})
