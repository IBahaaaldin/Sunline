import type { ByRegion, BySource, RegionId, ScenarioId, SourceId } from './types'

export const SOURCE_IDS: readonly SourceId[] = ['solar', 'wind', 'hydro', 'nuclear']

/** Hues checked for colour-vision separation and 3:1 contrast on the panel surface. */
export const SOURCES: Record<SourceId, { label: string; color: string }> = {
  solar: { label: 'Solar', color: '#c98500' },
  wind: { label: 'Wind', color: '#0d9488' },
  hydro: { label: 'Hydro', color: '#3b82f6' },
  nuclear: { label: 'Nuclear', color: '#db2777' },
}

export interface RegionConfig {
  id: RegionId
  name: string
  lon: number
  lat: number
  /** Average demand, GW. */
  baseDemand: number
  /** Installed capacity, GW. */
  capacity: BySource
  nodes: number
  cities: readonly { name: string; lon: number; lat: number }[]
}

export const REGIONS: readonly RegionConfig[] = [
  {
    id: 'na', name: 'North America', lon: -97, lat: 39, baseDemand: 150, nodes: 4620,
    capacity: { solar: 110, wind: 110, hydro: 45, nuclear: 44 },
    cities: [
      { name: 'Chicago', lon: -87.6, lat: 41.9 }, { name: 'Austin', lon: -97.7, lat: 30.3 },
      { name: 'Vancouver', lon: -123.1, lat: 49.3 }, { name: 'Boston', lon: -71, lat: 42.4 },
      { name: 'Mexico City', lon: -99.1, lat: 19.4 }, { name: 'Los Angeles', lon: -118.2, lat: 34 },
    ],
  },
  {
    id: 'sa', name: 'South America', lon: -56, lat: -14, baseDemand: 48, nodes: 1480,
    capacity: { solar: 40, wind: 28, hydro: 52, nuclear: 3 },
    cities: [
      { name: 'São Paulo', lon: -46.6, lat: -23.6 }, { name: 'Santiago', lon: -70.7, lat: -33.4 },
      { name: 'Bogotá', lon: -74.1, lat: 4.7 }, { name: 'Buenos Aires', lon: -58.4, lat: -34.6 },
    ],
  },
  {
    id: 'eu', name: 'Europe', lon: 14, lat: 50, baseDemand: 120, nodes: 4110,
    capacity: { solar: 90, wind: 105, hydro: 38, nuclear: 46 },
    cities: [
      { name: 'Hamburg', lon: 10, lat: 53.6 }, { name: 'Madrid', lon: -3.7, lat: 40.4 },
      { name: 'Oslo', lon: 10.8, lat: 59.9 }, { name: 'Lyon', lon: 4.8, lat: 45.8 },
      { name: 'Warsaw', lon: 21, lat: 52.2 }, { name: 'Athens', lon: 23.7, lat: 38 },
    ],
  },
  {
    id: 'af', name: 'Africa', lon: 22, lat: 4, baseDemand: 52, nodes: 1390,
    capacity: { solar: 60, wind: 22, hydro: 26, nuclear: 3 },
    cities: [
      { name: 'Lagos', lon: 3.4, lat: 6.5 }, { name: 'Nairobi', lon: 36.8, lat: -1.3 },
      { name: 'Cairo', lon: 31.2, lat: 30 }, { name: 'Cape Town', lon: 18.4, lat: -33.9 },
      { name: 'Casablanca', lon: -7.6, lat: 33.6 },
    ],
  },
  {
    id: 'as', name: 'Asia', lon: 102, lat: 33, baseDemand: 230, nodes: 6240,
    capacity: { solar: 190, wind: 130, hydro: 90, nuclear: 52 },
    cities: [
      { name: 'Seoul', lon: 127, lat: 37.6 }, { name: 'Shenzhen', lon: 114, lat: 22.5 },
      { name: 'Mumbai', lon: 72.9, lat: 19.1 }, { name: 'Singapore', lon: 103.8, lat: 1.4 },
      { name: 'Osaka', lon: 135.5, lat: 34.7 }, { name: 'Dubai', lon: 55.3, lat: 25.2 },
      { name: 'Jakarta', lon: 106.8, lat: -6.2 },
    ],
  },
  {
    id: 'oc', name: 'Oceania', lon: 135, lat: -26, baseDemand: 24, nodes: 760,
    capacity: { solar: 30, wind: 25, hydro: 9, nuclear: 0 },
    cities: [
      { name: 'Perth', lon: 115.9, lat: -31.9 }, { name: 'Brisbane', lon: 153, lat: -27.5 },
      { name: 'Melbourne', lon: 145, lat: -37.8 }, { name: 'Auckland', lon: 174.8, lat: -36.8 },
    ],
  },
]

export const REGION_IDS: readonly RegionId[] = REGIONS.map((r) => r.id)
export const REGION_NAME = Object.fromEntries(REGIONS.map((r) => [r.id, r.name])) as ByRegion<string>
export const TOTAL_NODES = REGIONS.reduce((sum, r) => sum + r.nodes, 0)

export const ALLOCATION_MIN = 0
export const ALLOCATION_MAX = 1.6
export const DEFAULT_ALLOCATIONS: ByRegion<number> = {
  na: 1.03, sa: 0.97, eu: 1.02, af: 0.95, as: 0.98, oc: 1.04,
}

export const STORAGE_POWER = 110 // GW
export const STORAGE_ENERGY = 1200 // GWh
export const STORAGE_TARGET = 0.6
export const HYDRO_RANGE = [0.2, 0.95] as const
/** Tonnes of CO2 avoided per GWh, against an average fossil mix. */
export const CARBON_PER_GWH = 440

export const HISTORY_STEP_MIN = 15
export const HISTORY_POINTS = 97 // 24 hours, both ends included
export const MAX_EVENTS = 300

interface ScenarioConfig {
  id: ScenarioId
  label: string
  description: string
  demand: Partial<ByRegion<number>>
  wind: number
  nuclear: Partial<ByRegion<number>>
}

export const SCENARIOS: readonly ScenarioConfig[] = [
  { id: 'normal', label: 'Normal day', description: 'Typical demand and weather everywhere.', demand: {}, wind: 1, nuclear: {} },
  { id: 'heatwave', label: 'Asian heatwave', description: 'Cooling load pushes Asian demand up by 30%.', demand: { as: 1.3 }, wind: 1, nuclear: {} },
  { id: 'windlull', label: 'Global wind lull', description: 'Wind output drops to a third of normal.', demand: {}, wind: 0.33, nuclear: {} },
  { id: 'reactor', label: 'Reactor trips', description: 'Reactors shut down in Europe and North America.', demand: {}, wind: 1, nuclear: { eu: 0.15, na: 0.35 } },
]

export const SPEEDS = [
  { label: '1×', minutes: 2, hint: '2 grid minutes per second' },
  { label: '4×', minutes: 8, hint: '8 grid minutes per second' },
  { label: '10×', minutes: 20, hint: '20 grid minutes per second' },
] as const
