import { describe, expect, it, vi } from 'vitest'
import { MAX_EVENTS, REGION_IDS, SCENARIOS, SOURCE_IDS, STORAGE_POWER } from './config'
import { advance, autoBalance, createSimulation, setAllocation, setScenario } from './engine'
import { filterEvents, NO_FILTERS } from './filterEvents'
import { attempt, MAX_FAULTS, type Session } from './session'
import { subsolarPoint, sunElevation } from './solar'
import type { SimState } from './types'

const NOW = Date.UTC(2026, 2, 14, 9, 30)
const setAll = (state: SimState, value: number) => REGION_IDS.reduce((s, id) => setAllocation(s, id, value), state)
const run = (state: SimState, steps: number, minutes = 15) => {
  let s = state
  for (let i = 0; i < steps; i++) s = advance(s, minutes)
  return s
}

describe('initial state', () => {
  const state = createSimulation(NOW)

  it('starts with a full day of data and a populated log', () => {
    expect(state.t).toBe(NOW)
    expect(state.history.length).toBeGreaterThanOrEqual(96)
    expect(state.events.length).toBeGreaterThan(25)
    expect(new Set(state.events.map((e) => e.severity)).size).toBe(3)
    expect(new Set(state.events.map((e) => e.kind)).size).toBe(3)
    expect(state.snapshot.status).toBe('stable')
  })

  it('is deterministic', () => {
    expect(run(createSimulation(NOW), 20)).toEqual(run(createSimulation(NOW), 20))
  })
})

describe('physics', () => {
  it('conserves energy and stays inside limits in every scenario', () => {
    for (const { id } of SCENARIOS) {
      for (const level of [0, 0.5, 1, 1.6]) {
        let s = setAll(setScenario(createSimulation(NOW), id), level)
        for (let i = 0; i < 200; i++) {
          s = advance(s, 20)
          const { snapshot: g } = s
          const supplied = g.regions.reduce((sum, r) => sum + r.supplied, 0)
          expect(supplied).toBeCloseTo(g.generation + g.storagePower, 4)
          expect(Math.abs(g.storagePower)).toBeLessThanOrEqual(STORAGE_POWER + 1e-9)
          expect(g.storageCharge).toBeGreaterThanOrEqual(0)
          expect(g.storageCharge).toBeLessThanOrEqual(1)
          expect(g.stability).toBeGreaterThanOrEqual(0)
          expect(g.stability).toBeLessThanOrEqual(100)
          for (const src of SOURCE_IDS) expect(g.sources[src]).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('stays stable for a week when left alone', () => {
    let s = createSimulation(NOW)
    for (let i = 0; i < 7 * 24; i++) {
      s = advance(s, 60)
      expect(s.snapshot.stability).toBeGreaterThan(85)
    }
  })

  it('puts the sun over the right side of the planet', () => {
    const noon = subsolarPoint(Date.UTC(2026, 5, 21, 12))
    expect(noon.lon).toBeCloseTo(0)
    expect(noon.lat).toBeGreaterThan(23)
    expect(sunElevation(0, 23, noon)).toBeGreaterThan(0.99)
    expect(sunElevation(180, 0, noon)).toBeLessThan(0)
  })
})

describe('controls', () => {
  const state = createSimulation(NOW)

  it('handles extreme allocations', () => {
    const dark = setAll(state, 0).snapshot
    expect(dark.status).toBe('critical')
    expect(dark.regions.every((r) => r.status === 'outage')).toBe(true)
    const over = setAll(state, 1.6).snapshot
    expect(over.reserve).toBeLessThan(0)
    expect(over.status).toBe('critical')
  })

  it('clamps bad slider input', () => {
    expect(setAllocation(state, 'eu', 99).allocations.eu).toBe(1.6)
    expect(setAllocation(state, 'eu', -4).allocations.eu).toBe(0)
    expect(setAllocation(state, 'eu', NaN)).toBe(state)
  })

  it('recovers from any slider position with auto-balance', () => {
    for (const level of [0, 0.3, 1.6]) {
      const fixed = autoBalance(setAll(state, level))
      expect(fixed.snapshot.stability).toBeGreaterThan(90)
      expect(fixed.events[0]?.kind).toBe('optimization')
    }
  })

  it('logs a regional outage once', () => {
    const s = run(setAllocation(state, 'eu', 0.2), 4)
    expect(s.events.filter((e) => e.title === 'Regional outage')).toHaveLength(1)
  })

  it('caps the log', () => {
    expect(run(state, 900).events.length).toBe(MAX_EVENTS)
  })
})

describe('event filters', () => {
  const { events } = createSimulation(NOW)

  it('treats blank and symbol-heavy queries safely', () => {
    expect(filterEvents(events, { ...NO_FILTERS, query: '   ' })).toHaveLength(events.length)
    expect(filterEvents(events, { ...NO_FILTERS, query: '(.*[' })).toHaveLength(0)
  })

  it('combines filters and ignores accents', () => {
    const hits = filterEvents(events, { ...NO_FILTERS, kind: 'alert', severity: 'warning' })
    expect(hits.every((e) => e.kind === 'alert' && e.severity === 'warning')).toBe(true)
    const accent = [{ ...events[0]!, detail: 'Fault near São Paulo' }]
    expect(filterEvents(accent, { ...NO_FILTERS, query: 'sao paulo' })).toHaveLength(1)
  })
})

describe('fault handling', () => {
  it('keeps the last good state, counts faults and recovers', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const good: Session = { sim: createSimulation(NOW), faults: 0 }
    const broken = (sim: SimState) => advance({ ...sim, hydro: NaN }, 5)
    let session = good
    for (let i = 0; i < MAX_FAULTS; i++) session = attempt(session, broken)
    expect(session.faults).toBe(MAX_FAULTS)
    expect(session.sim).toBe(good.sim)
    expect(attempt(session, (sim) => advance(sim, 5)).faults).toBe(0)
    warn.mockRestore()
  })
})
