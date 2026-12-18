/**
 * Pure dirty-state helpers: compare a form draft to its baseline.
 * Used so close/cancel/Escape only prompt when something actually changed.
 */

/** True when any own enumerable key differs between current and initial (shallow). */
export function hasDraftChanges(
  current: object,
  initial: object,
): boolean {
  const currentRecord = current as Record<string, unknown>
  const initialRecord = initial as Record<string, unknown>
  const keys = new Set([...Object.keys(currentRecord), ...Object.keys(initialRecord)])
  for (const key of keys) {
    if (!Object.is(currentRecord[key], initialRecord[key])) return true
  }
  return false
}

/** Dirty check for single-string drafts (e.g. milestone title). */
export function hasStringDraftChanges(current: string, initial: string): boolean {
  return current !== initial
}
