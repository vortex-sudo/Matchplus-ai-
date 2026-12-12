import { useEffect, useState } from 'react'

/** Re-renders every `ms` so elapsed-time displays (match minute, "updated 30s ago") stay current. */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}
