import { REGIONS, REGION_NAME, type RegionConfig } from './config'
import { nextRandom } from './random'
import type { EventKind, GridEvent, GridSnapshot, RegionReading, Severity, SimState } from './types'

export type EventDraft = Omit<GridEvent, 'id'>

interface Template {
  severity: Severity
  kind: EventKind
  weight: number
  /** Only pick this event when it makes sense for the region right now. */
  when?: (reading: RegionReading, region: RegionConfig) => boolean
  title: string
  /** `vary` is a random number from 0 to 1, for readings other than power. */
  detail: (city: string, mw: number, vary: number) => string
  /** Range in MW. Omit for events with no power impact. */
  impact?: readonly [number, number]
}

const isDay = (r: RegionReading) => r.daylight > 0.2
const isNight = (r: RegionReading) => r.daylight <= 0

const TEMPLATES: readonly Template[] = [
  { severity: 'info', kind: 'optimization', weight: 5, title: 'EV charging shifted', impact: [40, 420],
    detail: (city, mw) => `Moved ${mw} MW of vehicle charging in ${city} to a cheaper hour` },
  { severity: 'info', kind: 'optimization', weight: 4, title: 'Battery schedule improved', impact: [60, 380],
    detail: (city, mw) => `Storage near ${city} will now release ${mw} MW at the evening peak` },
  { severity: 'info', kind: 'optimization', weight: 3, title: 'Route losses reduced', impact: [20, 160],
    detail: (city, mw) => `New power path through ${city} saves ${mw} MW of line loss` },
  { severity: 'info', kind: 'optimization', weight: 3, title: 'Building load smoothed', impact: [30, 210],
    detail: (city, mw) => `Pre-cooled offices in ${city} to cut the next peak by ${mw} MW` },
  { severity: 'info', kind: 'optimization', weight: 2, title: 'Demand forecast updated',
    detail: (city) => `Forecast error for ${city} fell below 2% after retraining` },
  { severity: 'info', kind: 'adjustment', weight: 4, title: 'Voltage corrected',
    detail: (city) => `Tap changer at ${city} East stepped to hold 400 kV` },
  { severity: 'info', kind: 'adjustment', weight: 4, title: 'Hydro output raised', impact: [120, 900],
    detail: (city, mw) => `Turbines upstream of ${city} ramped up by ${mw} MW` },
  { severity: 'info', kind: 'adjustment', weight: 3, title: 'Turbines re-angled', impact: [30, 260],
    detail: (city, mw) => `Wind farm outside ${city} turned to face new wind, adding ${mw} MW` },
  { severity: 'info', kind: 'adjustment', weight: 3, when: isNight, title: 'Street lighting dimmed', impact: [5, 45],
    detail: (city, mw) => `Smart lighting in ${city} lowered to 60%, saving ${mw} MW` },
  { severity: 'info', kind: 'adjustment', weight: 2, title: 'Smart meters back online',
    detail: (city) => `A meter cluster in ${city} reconnected after a firmware update` },
  { severity: 'warning', kind: 'alert', weight: 3, when: isDay, title: 'Cloud front reduced solar', impact: [150, 1200],
    detail: (city, mw) => `Solar near ${city} is ${mw} MW below forecast` },
  { severity: 'warning', kind: 'alert', weight: 3, title: 'Transformer running hot',
    detail: (city, _, vary) => `Unit T${1 + Math.floor(vary * 6)} at ${city} North reached ${Math.round(84 + vary * 14)} °C, cooling started` },
  { severity: 'warning', kind: 'alert', weight: 2, title: 'Line close to its limit', impact: [200, 900],
    detail: (city, mw, vary) => `The ${city} ring line is at ${Math.round(90 + vary * 8)}% of its rating, carrying ${mw} MW` },
  { severity: 'warning', kind: 'alert', weight: 2, title: 'Sensor data delayed',
    detail: (city, _, vary) => `Readings from ${city} substations are arriving ${Math.round(4 + vary * 11)} s late` },
  { severity: 'warning', kind: 'adjustment', weight: 1.5, title: 'Factory load reduced', impact: [80, 520],
    detail: (city, mw) => `Industrial sites around ${city} cut use by ${mw} MW on request` },
  { severity: 'critical', kind: 'alert', weight: 0.9, title: 'Breaker tripped', impact: [300, 1400],
    detail: (city, mw) => `Fault isolated at ${city} South, ${mw} MW moved to the backup feeder` },
  { severity: 'critical', kind: 'alert', weight: 0.6, title: 'Inverter bank failed', impact: [180, 760],
    detail: (city, mw) => `Battery site at ${city} lost ${mw} MW, repair crew sent` },
]

/** Average ambient events per simulated minute. */
const EVENT_RATE = 0.042

export function ambientEvent(
  t: number,
  minutes: number,
  snapshot: GridSnapshot,
  seed: number,
  recentTitles: readonly string[] = [],
): { draft: EventDraft | null; seed: number } {
  let s = seed
  const roll = () => {
    const [value, next] = nextRandom(s)
    s = next
    return value
  }
  if (roll() > 1 - Math.exp(-EVENT_RATE * minutes)) return { draft: null, seed: s }

  const region = REGIONS[Math.floor(roll() * REGIONS.length)]!
  const reading = snapshot.regions.find((r) => r.id === region.id)!
  const options = TEMPLATES.filter(
    (tpl) => !recentTitles.includes(tpl.title) && (!tpl.when || tpl.when(reading, region)),
  )
  let pick = roll() * options.reduce((sum, tpl) => sum + tpl.weight, 0)
  const template = options.find((tpl) => (pick -= tpl.weight) <= 0) ?? options[0]!
  const city = region.cities[Math.floor(roll() * region.cities.length)]!.name

  // Scale to the region, so a small network never reports a huge event.
  const size = Math.sqrt(region.baseDemand / 230)
  const [low, high] = template.impact ?? [0, 0]
  const mw = Math.max(1, Math.round((low + roll() * (high - low)) * size))
  return {
    seed: s,
    draft: {
      // Spread events inside the step so timestamps do not all land on round minutes.
      t: t - Math.floor(roll() * minutes * 60_000),
      severity: template.severity,
      kind: template.kind,
      region: region.id,
      title: template.title,
      detail: template.detail(city, mw, roll()),
      impact: template.impact ? mw : null,
    },
  }
}

/** Events caused by a region moving between balanced, surplus, short and outage. */
export function statusEvents(state: Pick<SimState, 'loggedStatus'>, t: number, snapshot: GridSnapshot): EventDraft[] {
  return snapshot.regions.flatMap((r): EventDraft[] => {
    const before = state.loggedStatus[r.id]
    if (before === r.status) return []
    const name = REGION_NAME[r.id]
    const percent = Math.round(r.coverage * 100)
    const impact = Math.round(Math.abs(r.supplied - r.demand) * 1000)
    const base = { t, region: r.id, impact }
    switch (r.status) {
      case 'outage':
        return [{ ...base, severity: 'critical', kind: 'alert', title: 'Regional outage',
          detail: `${name} is getting ${percent}% of the power it needs, rolling blackouts started` }]
      case 'short':
        return [{ ...base, severity: 'warning', kind: 'alert', title: 'Supply below demand',
          detail: `${name} is getting ${percent}% of the power it needs` }]
      case 'surplus':
        return [{ ...base, severity: 'warning', kind: 'alert', title: 'Too much power sent',
          detail: `${name} is getting ${percent}% of the power it needs, frequency rising` }]
      case 'balanced':
        return [{ ...base, severity: 'info', kind: 'adjustment', impact: null, title: 'Region back in balance',
          detail: `${name} supply matches demand again` }]
    }
  })
}
