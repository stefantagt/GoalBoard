import { describe, expect, it } from 'vitest'

describe('milestone title validation', () => {
  function validateMilestoneTitle(title: string): { valid: boolean; error?: string } {
    const trimmed = title.trim()
    if (!trimmed) {
      return { valid: false, error: 'Delmålet behöver en titel.' }
    }
    return { valid: true }
  }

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
