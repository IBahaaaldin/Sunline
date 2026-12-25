import {
  ALLOCATION_MAX, ALLOCATION_MIN, CARBON_PER_GWH, DEFAULT_ALLOCATIONS, HISTORY_STEP_MIN, MAX_EVENTS, REGIONS,
  REGION_IDS, SCENARIOS, STORAGE_TARGET,
} from './config'
import { ambientEvent, statusEvents, type EventDraft } from './events'
import { balancedAllocation, clamp, isHealthy, solveGrid } from './physics'
import type { ByRegion, GridSnapshot, HistoryPoint, RegionId, RegionStatus, ScenarioId, SimState } from './types'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const toPoint = (t: number, s: GridSnapshot, carbon: number): HistoryPoint => ({
  t, ...s.sources, demand: s.demand, efficiency: s.efficiency, nodes: s.activeNodes, carbon,
})

function addEvents(state: SimState, drafts: EventDraft[]): Pick<SimState, 'events' | 'nextEventId'> {
  if (drafts.length === 0) return { events: state.events, nextEventId: state.nextEventId }
  const added = drafts.map((d, i) => ({ ...d, id: state.nextEventId + i }))
  return {
    events: [...added.reverse(), ...state.events].slice(0, MAX_EVENTS),
    nextEventId: state.nextEventId + drafts.length,
  }
}

/** Adds a point for each new 15-minute slot, and keeps the last point live in between. */
function record(history: HistoryPoint[], point: HistoryPoint): HistoryPoint[] {
  const slot = (t: number) => Math.floor(t / (HISTORY_STEP_MIN * MINUTE))
  const last = history.at(-1)
  const kept = last && slot(last.t) === slot(point.t) ? history.slice(0, -1) : history
  return [...kept.filter((p) => p.t >= point.t - DAY), point]
}

/** Moves the whole grid forward. Pure: the same state and minutes always give the same result. */
export function advance(state: SimState, minutes: number): SimState {
  const t = state.t + minutes * MINUTE
  const solved = solveGrid({ ...state, t, minutes })
  if (!isHealthy(solved.snapshot)) throw new Error('Simulation step produced an invalid reading')

  const { snapshot, hydro, charge } = solved
  const { solar, wind, hydro: water, nuclear } = snapshot.sources
  const carbon = state.carbon + (solar + wind + water + nuclear) * (minutes / 60) * CARBON_PER_GWH
  const ambient = ambientEvent(t, minutes, snapshot, state.seed, state.events.slice(0, 4).map((e) => e.title))
  const drafts = [...(ambient.draft ? [ambient.draft] : []), ...statusEvents(state, t, snapshot)]

  return {
    ...state,
    t, hydro, charge, carbon, snapshot,
    seed: ambient.seed,
    loggedStatus: Object.fromEntries(snapshot.regions.map((r) => [r.id, r.status])) as ByRegion<RegionStatus>,
    history: record(state.history, toPoint(t, snapshot, carbon)),
    ...addEvents(state, drafts),
  }
}

/** Re-solves the present moment after a control changes, so the UI responds even while paused. */
function resolveNow(state: SimState): SimState {
  const solved = solveGrid({ ...state, minutes: 0 })
  if (!isHealthy(solved.snapshot)) return state
  return {
    ...state,
    snapshot: solved.snapshot,
    history: record(state.history, toPoint(state.t, solved.snapshot, state.carbon)),
  }
}

export function setAllocation(state: SimState, region: RegionId, value: number): SimState {
  if (!Number.isFinite(value)) return state
  const next = clamp(value, ALLOCATION_MIN, ALLOCATION_MAX)
  if (next === state.allocations[region]) return state
  return resolveNow({ ...state, allocations: { ...state.allocations, [region]: next } })
}

export function autoBalance(state: SimState): SimState {
  const share = Math.round(balancedAllocation(state.snapshot, state.allocations) * 100) / 100
  const allocations = Object.fromEntries(REGION_IDS.map((id) => [id, share])) as ByRegion<number>
  const next = resolveNow({ ...state, allocations })
  const gained = next.snapshot.stability - state.snapshot.stability
  const moved = next.snapshot.regions.reduce((sum, r, i) => {
    return sum + Math.abs(r.supplied - state.snapshot.regions[i]!.supplied)
  }, 0)
  return {
    ...next,
    ...addEvents(next, [{
      t: state.t,
      severity: 'info',
      kind: 'optimization',
      region: 'global',
      title: 'Grid auto-balanced',
      detail:
        share < 1
          ? `Not enough power for everyone, so each region now gets ${Math.round(share * 100)}% of its demand`
          : `Every region set to 100% of its demand, stability ${gained >= 0 ? 'up' : 'down'} ${Math.abs(gained).toFixed(1)} points`,
      impact: Math.round(moved * 1000),
    }]),
  }
}

export function setScenario(state: SimState, scenario: ScenarioId): SimState {
  if (scenario === state.scenario) return state
  const config = SCENARIOS.find((s) => s.id === scenario)
  if (!config) return state
  const next = resolveNow({ ...state, scenario })
  return {
    ...next,
    ...addEvents(next, [{
      t: state.t,
      severity: scenario === 'normal' ? 'info' : 'warning',
      kind: scenario === 'normal' ? 'adjustment' : 'alert',
      region: 'global',
      title: `Scenario: ${config.label}`,
      detail: config.description.replace(/\.$/, ''),
      impact: null,
    }]),
  }
}

/** Builds a grid that has already been running for a day, so nothing starts empty. */
export function createSimulation(now: number, seed = 20_25): SimState {
  const start = now - 2 * DAY
  const allocations = { ...DEFAULT_ALLOCATIONS }
  const first = solveGrid({ t: start, allocations, scenario: 'normal', hydro: 170, charge: STORAGE_TARGET, minutes: 0 })
  let state: SimState = {
    t: start,
    startedAt: now - DAY,
    allocations,
    scenario: 'normal',
    hydro: first.hydro,
    charge: first.charge,
    carbon: 0,
    snapshot: first.snapshot,
    history: [],
    events: [],
    nextEventId: 1,
    seed,
    loggedStatus: Object.fromEntries(REGIONS.map((r) => [r.id, 'balanced'])) as ByRegion<RegionStatus>,
  }
  const steps = DAY / (HISTORY_STEP_MIN * MINUTE)
  // The first day only settles hydro and batteries; the second one is kept.
  for (let i = 0; i < steps; i++) state = advance(state, HISTORY_STEP_MIN)
  state = { ...state, events: [], history: state.history.slice(-1), carbon: 0 }
  for (let i = 0; i < steps; i++) state = advance(state, HISTORY_STEP_MIN)
  return state
}
