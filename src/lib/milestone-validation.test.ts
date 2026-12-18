import { describe, expect, it } from 'vitest'
import { validateMilestoneTitle } from './titleValidation'

describe('milestone title validation', () => {
  it('rejects empty title', () => {
    expect(validateMilestoneTitle('').valid).toBe(false)
    expect(validateMilestoneTitle('').error).toBe('Delmålet behöver en titel.')
  })

  it('rejects whitespace-only title', () => {
    expect(validateMilestoneTitle('   ').valid).toBe(false)
    expect(validateMilestoneTitle('   ').error).toBe('Delmålet behöver en titel.')
  })

  it('accepts non-empty title', () => {
    expect(validateMilestoneTitle('Implementera feature').valid).toBe(true)
    expect(validateMilestoneTitle('Implementera feature').error).toBeUndefined()
  })

  it('trims whitespace from title', () => {
    expect(validateMilestoneTitle('  Implementera feature  ').valid).toBe(true)
  })
})
