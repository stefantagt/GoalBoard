import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './errors'
import { deniedAccessCopy, unauthenticatedAccessCopy } from './accessMessages'

describe('deniedAccessCopy', () => {
  it('shows only a neutral message in production', () => {
    const copy = deniedAccessCopy('user-123', false)
    expect(copy.title).toBe('Åtkomst saknas')
    expect(copy.body).toBe('Det här kontot har inte åtkomst till GoalBoard.')
    expect(copy.sql).toBeNull()
    expect(JSON.stringify(copy)).not.toMatch(/allowed_users|INSERT INTO|Neon SQL/i)
  })

  it('may include a local SQL hint in development', () => {
    const copy = deniedAccessCopy('user-123', true)
    expect(copy.sql).toContain('INSERT INTO public.allowed_users')
    expect(copy.sql).toContain('user-123')
  })
})

describe('unauthenticatedAccessCopy', () => {
  it('explains that the session could not be verified', () => {
    const copy = unauthenticatedAccessCopy()
    expect(copy.title).toBe('Sessionen kunde inte verifieras')
    expect(copy.body.length).toBeGreaterThan(0)
  })
})

describe('authErrorMessage production', () => {
  it('avoids Neon Auth domain instructions in production', () => {
    const message = authErrorMessage('Invalid origin', { dev: false })
    expect(message).toBe('Inloggning från den här adressen är inte tillåten.')
    expect(message).not.toMatch(/Neon|Auth → Domains/i)
  })
})
