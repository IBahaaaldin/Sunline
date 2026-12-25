export type SourceId = 'solar' | 'wind' | 'hydro' | 'nuclear'
export type RegionId = 'na' | 'sa' | 'eu' | 'af' | 'as' | 'oc'
export type ScenarioId = 'normal' | 'heatwave' | 'windlull' | 'reactor'

export type Severity = 'critical' | 'warning' | 'info'
export type EventKind = 'alert' | 'adjustment' | 'optimization'

export type BySource = Record<SourceId, number>
export type ByRegion<T> = Record<RegionId, T>

/** How well a region's delivered power matches what it needs. */
export type RegionStatus = 'balanced' | 'surplus' | 'short' | 'outage'
export type GridStatus = 'stable' | 'strained' | 'critical'

export interface RegionReading {
  id: RegionId
  /** Power the region needs, GW. */
  demand: number
  /** Power sent to the region after network limits, GW. */
  supplied: number
  /** Power generated inside the region, GW. */
  generated: number
  /** supplied / demand */
  coverage: number
  /** 0 (night) to 1 (sun overhead). */
  daylight: number
  status: RegionStatus
}

export interface Flow {
  from: RegionId
  to: RegionId
  gw: number
}

export interface GridSnapshot {
  sources: BySource
  generation: number
  demand: number
  regions: RegionReading[]
  flows: Flow[]
  /** Positive while discharging, negative while charging, GW. */
  storagePower: number
  /** Battery charge, 0 to 1. */
  storageCharge: number
  frequency: number
  /** 0 to 100 */
  stability: number
  /** Spare capacity over requested power, as a fraction. Negative means overcommitted. */
  reserve: number
  /** 0 to 100 */
  efficiency: number
  unserved: number
  activeNodes: number
  status: GridStatus
}

export interface HistoryPoint extends BySource {
  /** Epoch milliseconds, UTC. */
  t: number
  demand: number
  efficiency: number
  nodes: number
  carbon: number
}

export interface GridEvent {
  id: number
  t: number
  severity: Severity
  kind: EventKind
  region: RegionId | 'global'
  title: string
  detail: string
  /** Power affected, MW. Null when the event has no direct power impact. */
  impact: number | null
}

export interface SimState {
  t: number
  /** When carbon counting began. */
  startedAt: number
  allocations: ByRegion<number>
  scenario: ScenarioId
  hydro: number
  charge: number
  carbon: number
  snapshot: GridSnapshot
  history: HistoryPoint[]
  events: GridEvent[]
  nextEventId: number
  /** Last status written to the log per region, so each change is logged once. */
  loggedStatus: ByRegion<RegionStatus>
  seed: number
}
