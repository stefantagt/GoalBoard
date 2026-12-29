import { execFileSync } from 'node:child_process'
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

    // Lokal parse: alltid kalenderdag 15 kl 00:00 lokal tid.
    expect(local.getFullYear()).toBe(2026)
    expect(local.getMonth()).toBe(5)
    expect(local.getDate()).toBe(15)
    expect(local.getHours()).toBe(0)
    expect(utcParsed.getUTCDate()).toBe(15)
    expect(utcParsed.getUTCHours()).toBe(0)

    // I UTC sammanfaller tidpunkterna; väster om Greenwich skiljer de sig
    // (verifieras i zontestet nedan via process.env.TZ).
    const offsetMinutes = local.getTimezoneOffset()
    if (offsetMinutes > 0) {
      expect(local.getTime()).not.toBe(utcParsed.getTime())
      expect(utcParsed.getDate()).toBe(14)
    }

    const todayLocal = new Date(2026, 5, 15)
    expect(calendarDaysUntil(value, todayLocal)).toBe(0)
    expect(getDeadlineStatus(value, false, todayLocal)).toBe('red')
  })

  it('holds the calendar day in timezones west and east of Greenwich', () => {
    for (const tz of ['America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Honolulu', 'Europe/Stockholm']) {
      const parts = localDatePartsInTz('2026-06-15T00:00:00', tz)
      expect(parts, tz).toEqual({ y: 2026, m: 6, day: 15, hours: 0 })

      const utcShift = utcDateOnlyLocalParts('2026-06-15', tz)
      // UTC-midnatt för date-only ska skilja sig i minst en zon väster om Greenwich.
      if (tz === 'America/Los_Angeles' || tz === 'Pacific/Honolulu') {
        expect(utcShift.day, `${tz} UTC date-only`).toBe(14)
      }
    }
  })

  it('counts whole calendar days across Europe/Stockholm DST transitions', () => {
    // 2026-03-29: vårbyte CET→CEST (23h natt). 2026-10-25: höstbyte CEST→CET (25h natt).
    const spring = daysUntilInTz('2026-03-30', '2026-03-28T12:00:00', 'Europe/Stockholm')
    const autumn = daysUntilInTz('2026-10-26', '2026-10-24T12:00:00', 'Europe/Stockholm')
    expect(spring).toBe(2)
    expect(autumn).toBe(2)

    // Exakt på bytesdagarna: lokal midnatt ska fortfarande räknas som hela dagar.
    expect(daysUntilInTz('2026-03-29', '2026-03-29T15:00:00', 'Europe/Stockholm')).toBe(0)
    expect(daysUntilInTz('2026-10-25', '2026-10-25T15:00:00', 'Europe/Stockholm')).toBe(0)
    expect(daysUntilInTz('2026-03-30', '2026-03-29T10:00:00', 'Europe/Stockholm')).toBe(1)
    expect(daysUntilInTz('2026-10-24', '2026-10-25T10:00:00', 'Europe/Stockholm')).toBe(-1)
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

function localDatePartsInTz(isoLocal: string, tz: string): { y: number; m: number; day: number; hours: number } {
  const script = `
    const d = new Date(${JSON.stringify(isoLocal)});
    process.stdout.write(JSON.stringify({
      y: d.getFullYear(),
      m: d.getMonth() + 1,
      day: d.getDate(),
      hours: d.getHours(),
    }));
  `
  return JSON.parse(
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    }),
  )
}

function utcDateOnlyLocalParts(value: string, tz: string): { y: number; m: number; day: number } {
  const script = `
    const d = new Date(${JSON.stringify(value)});
    process.stdout.write(JSON.stringify({
      y: d.getFullYear(),
      m: d.getMonth() + 1,
      day: d.getDate(),
    }));
  `
  return JSON.parse(
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    }),
  )
}

/** Kör calendarDaysUntil-logiken i en vald TZ (samma algoritm som i deadlineStatus). */
function daysUntilInTz(target: string, todayIsoLocal: string, tz: string): number {
  const script = `
    const MS = 86_400_000;
    function parseLocal(value) {
      return /^\\d{4}-\\d{2}-\\d{2}$/.test(value)
        ? new Date(value + 'T00:00:00')
        : new Date(value);
    }
    function startOfDay(date) {
      return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }
    const today = new Date(${JSON.stringify(todayIsoLocal)});
    const end = startOfDay(parseLocal(${JSON.stringify(target)}));
    const start = startOfDay(today);
    process.stdout.write(String(Math.round((end - start) / MS)));
  `
  return Number(
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    }),
  )
}
