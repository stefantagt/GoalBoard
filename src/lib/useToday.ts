import { useEffect, useState } from 'react'

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function msUntilNextLocalMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return Math.max(1, next.getTime() - now.getTime())
}

/**
 * Dagens lokala kalenderdatum, uppdateras vid midnatt samt när fliken
 * blir synlig eller fönstret får fokus (så deadline-status hänger med).
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => startOfLocalDay(new Date()))

  useEffect(() => {
    function refresh() {
      const next = startOfLocalDay(new Date())
      setToday((current) => (current.getTime() === next.getTime() ? current : next))
    }

    let timeoutId = 0

    function scheduleMidnight() {
      timeoutId = window.setTimeout(() => {
        refresh()
        scheduleMidnight()
      }, msUntilNextLocalMidnight())
    }

    scheduleMidnight()

    function onVisibility() {
      if (document.visibilityState === 'visible') refresh()
    }

    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearTimeout(timeoutId)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return today
}
