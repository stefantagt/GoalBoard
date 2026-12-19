import { describe, expect, it } from 'vitest'
import { productionErrorMessages } from './errors'
import { deniedAccessCopy, productionDeniedAccessCopy, unauthenticatedAccessCopy } from './accessMessages'

describe('deniedAccessCopy', () => {
  it('exposes only neutral production copy for the shipped path', () => {
    const copy = productionDeniedAccessCopy()
    expect(copy.title).toBe('Åtkomst saknas')
    expect(copy.body).toBe('Det här kontot har inte åtkomst till GoalBoard.')
    expect(copy.sql).toBeNull()
    expect(JSON.stringify(copy)).not.toMatch(/allowed_users|INSERT INTO|Neon SQL/i)
  })

  it('may include a local SQL hint when running under Vite DEV', () => {
    // Vitest runs with import.meta.env.DEV === true, so the DEV branch is active.
    expect(import.meta.env.DEV).toBe(true)
    const copy = deniedAccessCopy('user-123')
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

describe('production auth/error copy', () => {
  it('keeps production auth origin messaging free of Neon internals', () => {
    expect(productionErrorMessages.authOrigin).toBe('Inloggning från den här adressen är inte tillåten.')
    expect(productionErrorMessages.authOrigin).not.toMatch(/Neon|Auth → Domains/i)
  })

  it('keeps production database messages free of table and Neon internals', () => {
    expect(productionErrorMessages.permissionDenied).toBe('Åtkomst nekades.')
    expect(JSON.stringify(productionErrorMessages)).not.toMatch(/allowed_users|INSERT INTO|Data API|Neon Auth/i)
  })
})
