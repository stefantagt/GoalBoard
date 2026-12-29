import { describe, expect, it } from 'vitest'
import {
  calendarDaysUntil,
  deadlineRelativeLabel,
  getDeadlineStatus,
  parseLocalDate,
} from './deadlineStatus'

describe('getDeadlineStatus', () => {
  const today = new Date(2026, 10, 18) // 18 nov 2026 lokal tid

  it('is green when more than 7 days remain', () => {
    expect(getDeadlineStatus('2026-11-26', false, today)).toBe('green')
  })

  it('is yellow at exactly 7 days remaining', () => {
    expect(getDeadlineStatus('2026-11-25', false, today)).toBe('yellow')
  })

  it('is yellow with 1 day remaining', () => {
    expect(getDeadlineStatus('2026-11-19', false, today)).toBe('yellow')
  })

  it('is red when the date is today', () => {
    expect(getDeadlineStatus('2026-11-18', false, today)).toBe('red')
  })

  it('is red when the date was yesterday', () => {
    expect(getDeadlineStatus('2026-11-17', false, today)).toBe('red')
  })

  it('is done when completed even if the date has passed', () => {
    expect(getDeadlineStatus('2026-11-01', true, today)).toBe('done')
  })

  it('is none when no date is set', () => {
    expect(getDeadlineStatus(null, false, today)).toBe('none')
    expect(getDeadlineStatus(undefined, false, today)).toBe('none')
    expect(getDeadlineStatus('', false, today)).toBe('none')
  })
})

describe('local calendar date parsing', () => {
  it('keeps YYYY-MM-DD as local midnight components', () => {
    const local = parseLocalDate('2026-06-15')
    expect(local.getFullYear()).toBe(2026)
    expect(local.getMonth()).toBe(5)
    expect(local.getDate()).toBe(15)
    expect(local.getHours()).toBe(0)
    expect(local.getMinutes()).toBe(0)
  })

  it('parses YYYY-MM-DD as local calendar day (unlike UTC date-only)', () => {
    const value = '2026-06-15'
    const local = parseLocalDate(value)
    const utcParsed = new Date(value) // ES5 date-only = UTC midnight

    expect(local.getFullYear()).toBe(2026)
    expect(local.getMonth()).toBe(5)
    expect(local.getDate()).toBe(15)
    expect(local.getHours()).toBe(0)
    expect(utcParsed.getUTCDate()).toBe(15)
    expect(utcParsed.getUTCHours()).toBe(0)

    // I UTC sammanfaller tidpunkterna; väster om Greenwich skiljer de sig
    // (verifieras i tz-projekten som importerar samma parseDate).
    const offsetMinutes = local.getTimezoneOffset()
    if (offsetMinutes > 0) {
      expect(local.getTime()).not.toBe(utcParsed.getTime())
      expect(utcParsed.getDate()).toBe(14)
    }

    const todayLocal = new Date(2026, 5, 15)
    expect(calendarDaysUntil(value, todayLocal)).toBe(0)
    expect(getDeadlineStatus(value, false, todayLocal)).toBe('red')
  })
})

describe('deadlineRelativeLabel', () => {
  it('formats remaining and overdue days in Swedish', () => {
    expect(deadlineRelativeLabel('green', 10)).toBe('10 dagar kvar')
    expect(deadlineRelativeLabel('yellow', 5)).toBe('5 dagar kvar')
    expect(deadlineRelativeLabel('yellow', 1)).toBe('1 dag kvar')
    expect(deadlineRelativeLabel('red', 0)).toBe('Idag')
    expect(deadlineRelativeLabel('red', -1)).toBe('Försenad 1 dag')
    expect(deadlineRelativeLabel('red', -3)).toBe('Försenad 3 dagar')
    expect(deadlineRelativeLabel('done', -5)).toBeNull()
    expect(deadlineRelativeLabel('none', null)).toBeNull()
  })
})
