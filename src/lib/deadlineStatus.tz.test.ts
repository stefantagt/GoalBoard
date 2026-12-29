import { describe, expect, it } from 'vitest'
import { parseDate } from './dates'
import { calendarDaysUntil, getDeadlineStatus, parseLocalDate } from './deadlineStatus'

/**
 * Körs under Vitest-projekten `tz-west` (America/Los_Angeles) och `tz-east` (Asia/Tokyo).
 * Importerar den riktiga parseDate/deadlineStatus – en UTC-regression i dates.ts ska falla här.
 */
describe('local deadline parsing under project TZ', () => {
  it('parseDate keeps YYYY-MM-DD as local calendar midnight', () => {
    const value = '2026-06-15'
    const local = parseDate(value)
    expect(local.getFullYear()).toBe(2026)
    expect(local.getMonth()).toBe(5)
    expect(local.getDate()).toBe(15)
    expect(local.getHours()).toBe(0)
    expect(parseLocalDate(value).getTime()).toBe(local.getTime())
  })

  it('differs from UTC date-only parsing west of Greenwich', () => {
    const value = '2026-06-15'
    const local = parseDate(value)
    const utcParsed = new Date(value)

    expect(local.getDate()).toBe(15)
    expect(utcParsed.getUTCDate()).toBe(15)

    // Väster om Greenwich: UTC-midnatt för date-only blir föregående lokala dag.
    const westOfGreenwich = local.getTimezoneOffset() > 0
    if (westOfGreenwich) {
      expect(utcParsed.getDate()).toBe(14)
      expect(local.getTime()).not.toBe(utcParsed.getTime())
    } else {
      // Öster om / på Greenwich: lokal midnatt och UTC-midnatt kan skilja sig i tid men
      // kalenderdagen för UTC-parse är ofta fortfarande 15.
      expect(local.getDate()).toBe(15)
    }
  })

  it('calendarDaysUntil uses the real local parse', () => {
    const value = '2026-06-15'
    const today = new Date(2026, 5, 15, 18, 30, 0)
    expect(calendarDaysUntil(value, today)).toBe(0)
    expect(getDeadlineStatus(value, false, today)).toBe('red')
    expect(getDeadlineStatus(value, false, new Date(2026, 5, 16, 1, 0, 0))).toBe('red')
    expect(calendarDaysUntil(value, new Date(2026, 5, 16, 1, 0, 0))).toBe(-1)
  })
})
