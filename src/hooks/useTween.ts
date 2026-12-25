import { useEffect, useRef, useState } from 'react'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Eases a displayed number towards its latest value. */
export function useTween(target: number, duration = 700): number {
  const [shown, setShown] = useState(target)
  const current = useRef(target)

  useEffect(() => {
    if (!Number.isFinite(target)) return
    const from = Number.isFinite(current.current) ? current.current : target
    const length = prefersReducedMotion() ? 0 : duration
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = length === 0 ? 1 : Math.min(1, Math.max(0, (now - start) / length))
      current.current = from + (target - from) * (1 - (1 - progress) ** 3)
      setShown(current.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return shown
}
