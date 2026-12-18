import { describe, expect, it } from 'vitest'
import {
  validateGoalTitle,
  validateMilestoneTitle,
  validateProjectName,
  validateRequiredTitle,
  validateTaskTitle,
} from './titleValidation'

describe('validateRequiredTitle', () => {
  it('rejects empty and whitespace-only titles before ConfirmDialog', () => {
    expect(validateRequiredTitle('', 'Behöver titel.').valid).toBe(false)
    expect(validateRequiredTitle('   ', 'Behöver titel.').error).toBe('Behöver titel.')
  })

  it('accepts trimmed non-empty titles', () => {
    expect(validateRequiredTitle('  Klar  ', 'Behöver titel.').valid).toBe(true)
  })
})

describe('entity title helpers', () => {
  it('uses specific empty messages for each entity', () => {
    expect(validateGoalTitle('').error).toBe('Målet behöver en titel.')
    expect(validateMilestoneTitle('').error).toBe('Delmålet behöver en titel.')
    expect(validateTaskTitle('').error).toBe('Aktiviteten behöver en titel.')
    expect(validateProjectName('').error).toBe('Projektet behöver ett namn.')
  })
})
