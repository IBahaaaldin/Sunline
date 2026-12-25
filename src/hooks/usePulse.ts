import { useCallback, useEffect, useRef, useState } from 'react'

/** A flag that turns itself off. Used for short loading states after a filter changes. */
export function usePulse(ms: number): [active: boolean, start: () => void] {
  const [active, setActive] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const start = useCallback(() => {
    setActive(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setActive(false), ms)
  }, [ms])
  return [active, start]
}
