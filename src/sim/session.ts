import type { SimState } from './types'

/** Failed updates in a row before the simulation stops itself. */
export const MAX_FAULTS = 3

export interface Session {
  sim: SimState
  faults: number
}

/** Runs one update. On failure the last good state is kept, so the UI never shows broken data. */
export function attempt(session: Session, update: (sim: SimState) => SimState): Session {
  try {
    return { sim: update(session.sim), faults: 0 }
  } catch (error) {
    if (import.meta.env.DEV) console.warn('Simulation step skipped:', error)
    return { ...session, faults: session.faults + 1 }
  }
}
