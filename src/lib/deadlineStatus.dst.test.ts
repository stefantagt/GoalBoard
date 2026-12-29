import { describe, expect, it } from 'vitest'
import { calendarDaysUntil, getDeadlineStatus, parseLocalDate } from './deadlineStatus'

/**
 * Körs under Vitest-projektet `tz-stockholm` (Europe/Stockholm).
 * Använder riktiga parseLocalDate/calendarDaysUntil över sommartidsbyten 2026.
 */
describe('Europe/Stockholm DST calendar days', () => {
  it('parses transition dates as local midnight', () => {
    for (const value of ['2026-03-29', '2026-10-25']) {
      const local = parseLocalDate(value)
      expect(local.getFullYear()).toBe(2026)
      expect(local.getDate()).toBe(Number(value.slice(-2)))
      expect(local.getHours()).toBe(0)
    }
  })

  it('counts whole calendar days across spring forward (2026-03-29)', () => {
    // CET→CEST: natten är 23 timmar, men kalenderdifferensen ska vara hela dagar.
    expect(calendarDaysUntil('2026-03-30', new Date(2026, 2, 28, 12, 0, 0))).toBe(2)
    expect(calendarDaysUntil('2026-03-29', new Date(2026, 2, 29, 15, 0, 0))).toBe(0)
    expect(calendarDaysUntil('2026-03-30', new Date(2026, 2, 29, 10, 0, 0))).toBe(1)
    expect(getDeadlineStatus('2026-03-29', false, new Date(2026, 2, 29, 22, 0, 0))).toBe('red')
  })

  it('counts whole calendar days across fall back (2026-10-25)', () => {
    // CEST→CET: natten är 25 timmar.
    expect(calendarDaysUntil('2026-10-26', new Date(2026, 9, 24, 12, 0, 0))).toBe(2)
    expect(calendarDaysUntil('2026-10-25', new Date(2026, 9, 25, 15, 0, 0))).toBe(0)
    expect(calendarDaysUntil('2026-10-24', new Date(2026, 9, 25, 10, 0, 0))).toBe(-1)
    expect(getDeadlineStatus('2026-10-25', false, new Date(2026, 9, 25, 8, 0, 0))).toBe('red')
  })
})
