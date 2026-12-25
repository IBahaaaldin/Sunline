import {
  HYDRO_RANGE, REGIONS, SCENARIOS, SOURCE_IDS, STORAGE_ENERGY, STORAGE_POWER, STORAGE_TARGET, TOTAL_NODES,
  type RegionConfig,
} from './config'
import { subsolarPoint, sunElevation, type SubsolarPoint } from './solar'
import type {
  ByRegion, BySource, Flow, GridSnapshot, GridStatus, RegionId, RegionReading, RegionStatus, ScenarioId,
} from './types'

const HOUR_MS = 3_600_000
const TAU = Math.PI * 2
/** Minutes for hydro turbines to close most of the gap to their target. */
const HYDRO_RAMP_MIN = 80

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const wave = (hours: number, period: number, phase: number) => Math.sin((TAU * hours) / period + phase)
const bump = (hour: number, centre: number, width: number) => {
  const distance = Math.min(Math.abs(hour - centre), 24 - Math.abs(hour - centre))
  return Math.exp(-(distance ** 2) / (2 * width ** 2))
}

function regionDemand(region: RegionConfig, index: number, t: number, factor: number): number {
  const hours = t / HOUR_MS
  const local = (((hours + region.lon / 15) % 24) + 24) % 24
  const daily = 0.78 + 0.16 * bump(local, 9.5, 2.6) + 0.24 * bump(local, 19, 2.8) + 0.06 * bump(local, 14, 3)
  const noise = 0.008 * wave(hours, 1.7, index * 2.1) + 0.005 * wave(hours, 0.6, index)
  return region.baseDemand * factor * (daily + noise)
}

function regionSolar(region: RegionConfig, index: number, hours: number, sun: SubsolarPoint): number {
  const light =
    region.cities.reduce((sum, c) => sum + Math.max(0, sunElevation(c.lon, c.lat, sun)), 0) / region.cities.length
  const cloud = 0.86 + 0.07 * wave(hours, 9.3, index * 1.9) + 0.02 * wave(hours, 1.3, index)
  return region.capacity.solar * light * cloud
}

function regionWind(region: RegionConfig, index: number, hours: number, factor: number): number {
  const factorNow =
    0.41 + 0.1 * wave(hours, 31, index * 1.3) + 0.05 * wave(hours, 11, index * 2.7) + 0.018 * wave(hours, 2.3, index)
  return region.capacity.wind * factorNow * factor
}

function regionStatus(coverage: number): RegionStatus {
  if (coverage < 0.6) return 'outage'
  if (coverage < 0.93) return 'short'
  if (coverage > 1.1) return 'surplus'
  return 'balanced'
}

function gridStatus(stability: number): GridStatus {
  if (stability >= 85) return 'stable'
  if (stability >= 60) return 'strained'
  return 'critical'
}

/** Pairs regions with spare power to regions that need it, largest first. */
function routeFlows(net: { id: RegionId; gw: number }[]): Flow[] {
  const exporters = net.filter((r) => r.gw > 0.5).sort((a, b) => b.gw - a.gw).map((r) => ({ ...r }))
  const importers = net.filter((r) => r.gw < -0.5).sort((a, b) => a.gw - b.gw).map((r) => ({ id: r.id, gw: -r.gw }))
  const flows: Flow[] = []
  let e = 0
  let i = 0
  while (e < exporters.length && i < importers.length) {
    const from = exporters[e]!
    const to = importers[i]!
    const gw = Math.min(from.gw, to.gw)
    if (gw > 0.5) flows.push({ from: from.id, to: to.id, gw })
    from.gw -= gw
    to.gw -= gw
    if (from.gw <= 0.5) e++
    if (to.gw <= 0.5) i++
  }
  return flows
}

export interface PhysicsInput {
  t: number
  allocations: ByRegion<number>
  scenario: ScenarioId
  hydro: number
  charge: number
  /** Minutes since the last step. Zero recomputes the present without moving time on. */
  minutes: number
}

export interface PhysicsResult {
  snapshot: GridSnapshot
  hydro: number
  charge: number
}

export function solveGrid({ t, allocations, scenario, hydro, charge, minutes }: PhysicsInput): PhysicsResult {
  const conditions = SCENARIOS.find((s) => s.id === scenario) ?? SCENARIOS[0]!
  const hours = t / HOUR_MS
  const sun = subsolarPoint(t)

  const local = REGIONS.map((region, index) => ({
    region,
    demand: regionDemand(region, index, t, conditions.demand[region.id] ?? 1),
    solar: regionSolar(region, index, hours, sun),
    wind: regionWind(region, index, hours, conditions.wind),
    nuclear: region.capacity.nuclear * 0.92 * (conditions.nuclear[region.id] ?? 1),
    daylight: Math.max(0, sunElevation(region.lon, region.lat, sun)),
  }))
  const total = (pick: (r: (typeof local)[number]) => number) => local.reduce((sum, r) => sum + pick(r), 0)

  const demand = total((r) => r.demand)
  const requested = total((r) => r.demand * clamp(allocations[r.region.id], 0, 2))
  const available: BySource = {
    solar: total((r) => r.solar),
    wind: total((r) => r.wind),
    nuclear: total((r) => r.nuclear),
    hydro: 0,
  }
  const fixed = available.solar + available.wind + available.nuclear

  // Hydro follows whatever the other sources leave uncovered, and steers the batteries back to target.
  const hydroCapacity = REGIONS.reduce((sum, r) => sum + r.capacity.hydro, 0)
  const hydroMin = hydroCapacity * HYDRO_RANGE[0]
  const hydroMax = hydroCapacity * HYDRO_RANGE[1]
  const hydroTarget = clamp(requested - fixed + (STORAGE_TARGET - charge) * 220, hydroMin, hydroMax)
  const nextHydro = hydro + (hydroTarget - hydro) * (1 - Math.exp(-minutes / HYDRO_RAMP_MIN))
  available.hydro = nextHydro

  // Batteries absorb the difference, within their power and energy limits.
  const potential = fixed + nextHydro
  const span = Math.max(minutes / 60, 0.25)
  const maxDischarge = Math.min(STORAGE_POWER, (charge * STORAGE_ENERGY) / span)
  const maxCharge = Math.min(STORAGE_POWER, ((1 - charge) * STORAGE_ENERGY) / span)
  const gap = requested - potential
  const storagePower = gap >= 0 ? Math.min(gap, maxDischarge) : -Math.min(-gap, maxCharge)
  const nextCharge = clamp(charge - (storagePower * (minutes / 60)) / STORAGE_ENERGY, 0, 1)

  // Anything the batteries cannot take is switched off, starting with wind and solar.
  let curtail = Math.max(0, potential + storagePower - requested)
  const sources = { ...available }
  for (const group of [['solar', 'wind'], ['hydro', 'nuclear']] as const) {
    const size = group.reduce((sum, id) => sum + sources[id], 0)
    const cut = Math.min(curtail, size)
    if (size > 0) for (const id of group) sources[id] *= 1 - cut / size
    curtail -= cut
  }
  const generation = SOURCE_IDS.reduce((sum, id) => sum + sources[id], 0)
  const delivered = Math.max(0, generation + storagePower)
  const share = requested > 0 ? Math.min(1, delivered / requested) : 0

  const regions: RegionReading[] = local.map(({ region, ...r }) => {
    const supplied = r.demand * clamp(allocations[region.id], 0, 2) * share
    const coverage = r.demand > 0 ? supplied / r.demand : 1
    const scale = (id: keyof BySource) => (available[id] > 0 ? sources[id] / available[id] : 0)
    return {
      id: region.id,
      demand: r.demand,
      supplied,
      generated:
        r.solar * scale('solar') +
        r.wind * scale('wind') +
        r.nuclear * scale('nuclear') +
        (sources.hydro * region.capacity.hydro) / hydroCapacity,
      coverage,
      daylight: r.daylight,
      status: regionStatus(coverage),
    }
  })

  const flows = routeFlows(
    regions.map((r) => ({ id: r.id, gw: r.generated + (storagePower * r.demand) / demand - r.supplied })),
  )

  const oversupply = regions.reduce((sum, r) => sum + Math.max(0, r.supplied - r.demand), 0) / demand
  const unserved = regions.reduce((sum, r) => sum + Math.max(0, r.demand - r.supplied), 0)
  const deviation = regions.reduce((sum, r) => sum + Math.abs(r.supplied - r.demand), 0) / demand
  const worstShort = Math.max(0, ...regions.map((r) => 1 - r.coverage))
  const firm = fixed + hydroMax + maxDischarge
  const reserve = firm > 0 ? (firm - requested) / firm : -1

  const stability = clamp(
    99.8 - 90 * deviation - 40 * Math.max(0, worstShort - 0.05) - 25 * Math.max(0, 0.3 - reserve) - 140 * Math.max(0, 0.05 - reserve),
    0,
    100,
  )
  const imbalance = regions.reduce((sum, r) => sum + r.supplied - r.demand, 0) / demand
  const flowShare = flows.reduce((sum, f) => sum + f.gw, 0) / demand

  const darkNodes = REGIONS.reduce((sum, region, i) => {
    return sum + region.nodes * clamp((0.85 - regions[i]!.coverage) * 1.1, 0, 0.95)
  }, 0)
  const maintenance = 72 + 14 * wave(hours, 5.1, 0.4) + 6 * wave(hours, 0.7, 2)

  return {
    hydro: nextHydro,
    charge: nextCharge,
    snapshot: {
      sources,
      generation,
      demand,
      regions,
      flows,
      storagePower,
      storageCharge: nextCharge,
      frequency: 50 + clamp(imbalance * 1.8, -1.8, 1.8) + 0.006 * wave(hours, 0.9, 1),
      stability,
      reserve,
      efficiency: clamp(97.6 - 14 * flowShare - 70 * oversupply - 0.3 * wave(hours, 3.7, 1), 0, 100),
      unserved,
      activeNodes: Math.round(TOTAL_NODES - maintenance - darkNodes),
      status: gridStatus(stability),
    },
  }
}

/** The even split that serves everyone, or shares a shortage equally when there is not enough power. */
export function balancedAllocation(snapshot: GridSnapshot, allocations: ByRegion<number>): number {
  const requested = snapshot.regions.reduce((sum, r) => sum + r.demand * allocations[r.id], 0)
  // reserve = (firm - requested) / firm, solved for firm. With nothing requested there is always enough.
  const firm = snapshot.reserve < 1 ? requested / (1 - snapshot.reserve) : Infinity
  return clamp((firm * 0.94) / snapshot.demand, 0, 1)
}

export function isHealthy(snapshot: GridSnapshot): boolean {
  return [
    snapshot.generation, snapshot.demand, snapshot.stability, snapshot.frequency, snapshot.efficiency,
    snapshot.storageCharge, snapshot.activeNodes, ...snapshot.regions.flatMap((r) => [r.supplied, r.demand]),
  ].every(Number.isFinite)
}
