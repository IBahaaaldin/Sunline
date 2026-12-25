import { useCallback, useEffect, useRef, useState } from 'react'
import { SPEEDS } from '../sim/config'
import { advance, autoBalance, createSimulation, setAllocation, setScenario } from '../sim/engine'
import { attempt, MAX_FAULTS, type Session } from '../sim/session'
import type { RegionId, ScenarioId, SimState } from '../sim/types'

const TICK_MS = 1000
const SWITCH_MS = 450

const startSession = (): Session => ({ sim: createSimulation(Math.floor(Date.now() / 60_000) * 60_000), faults: 0 })

export function useSimulation() {
  const [session, setSession] = useState(startSession)
  const [wantsToRun, setWantsToRun] = useState(true)
  const [speed, setSpeed] = useState(0)
  const [switching, setSwitching] = useState(false)
  const switchTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const halted = session.faults >= MAX_FAULTS
  const running = wantsToRun && !halted
  const minutes = (SPEEDS[speed] ?? SPEEDS[0]).minutes

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      // Hidden tabs throttle timers anyway; skipping keeps the grid where the viewer left it.
      if (!document.hidden) setSession((s) => attempt(s, (sim) => advance(sim, minutes)))
    }, TICK_MS)
    return () => clearInterval(id)
  }, [running, minutes])

  useEffect(() => () => clearTimeout(switchTimer.current), [])

  const showSwitching = useCallback(() => {
    setSwitching(true)
    clearTimeout(switchTimer.current)
    switchTimer.current = setTimeout(() => setSwitching(false), SWITCH_MS)
  }, [])

  const apply = useCallback(
    (update: (sim: SimState) => SimState) => setSession((s) => attempt(s, update)),
    [],
  )

  return {
    sim: session.sim,
    running,
    halted,
    switching,
    speed,
    setSpeed,
    toggle: useCallback(() => {
      setWantsToRun((on) => !on)
      showSwitching()
    }, [showSwitching]),
    restart: useCallback(() => {
      setSession(startSession())
      setWantsToRun(true)
      showSwitching()
    }, [showSwitching]),
    allocate: useCallback((id: RegionId, value: number) => apply((s) => setAllocation(s, id, value)), [apply]),
    balance: useCallback(() => apply(autoBalance), [apply]),
    chooseScenario: useCallback((id: ScenarioId) => apply((s) => setScenario(s, id)), [apply]),
  }
}

export type Simulation = ReturnType<typeof useSimulation>
