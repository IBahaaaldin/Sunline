import type { CSSProperties, ReactNode } from 'react'
import { CircleCheck, OctagonAlert, Scale, TriangleAlert } from 'lucide-react'
import type { Simulation } from '../hooks/useSimulation'
import { useTween } from '../hooks/useTween'
import { fmt, signed } from '../lib/format'
import { GRID_STATUS, REGION_STATUS } from '../lib/status'
import { ALLOCATION_MAX, ALLOCATION_MIN, REGION_NAME, SCENARIOS } from '../sim/config'
import type { GridSnapshot, RegionId, RegionReading } from '../sim/types'
import { PanelHeader, Skeleton, selectStyle } from './ui'

const fraction = (value: number) => (value - ALLOCATION_MIN) / (ALLOCATION_MAX - ALLOCATION_MIN)
/** Where a value sits on the track, allowing for the width of the thumb. */
const trackPosition = (value: number) => `calc(${fraction(value) * 100}% + ${(0.5 - fraction(value)) * 20}px)`

function RegionSlider({ reading, allocation, selected, onChange }: {
  reading: RegionReading
  allocation: number
  selected: boolean
  onChange: (value: number) => void
}) {
  const status = REGION_STATUS[reading.status]
  const percent = Math.round(allocation * 100)
  const id = `allocation-${reading.id}`
  return (
    <div className={`-mx-2 rounded-lg px-2 pt-2 transition-colors ${selected ? 'bg-panel-raised' : ''}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-medium text-slate-100">{REGION_NAME[reading.id]}</label>
        <span className="text-sm text-slate-400">
          <span className={`mr-2 ${status.text}`}>{status.label}</span>
          <span className="inline-block w-12 text-right font-semibold text-slate-50 tabular-nums">{percent}%</span>
        </span>
      </div>
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute top-3 h-5 w-0.5 -translate-x-1/2 rounded-full bg-slate-500" style={{ left: trackPosition(1) }} />
        <input
          id={id}
          type="range"
          min={ALLOCATION_MIN * 100}
          max={ALLOCATION_MAX * 100}
          step={1}
          value={percent}
          onChange={(e) => onChange(e.currentTarget.valueAsNumber / 100)}
          aria-valuetext={`${percent}% of demand, ${status.label}`}
          className="range-input relative block"
          style={{ '--fill': trackPosition(allocation), '--tone': status.hex } as CSSProperties}
        />
      </div>
    </div>
  )
}

function StabilityGauge({ value, status }: { value: number; status: GridSnapshot['status'] }) {
  const shown = useTween(value, 350)
  const { hex, label, text } = GRID_STATUS[status]
  const R = 80
  const length = Math.PI * R
  const arc = `M20 100 A${R} ${R} 0 0 1 180 100`
  return (
    <div className="relative mx-auto w-full max-w-64" role="img" aria-label={`System stability ${fmt(value)} out of 100, ${label}`}>
      <svg viewBox="0 0 200 112" className="w-full" aria-hidden>
        <path d={arc} fill="none" stroke={hex} strokeOpacity="0.16" strokeWidth="12" strokeLinecap="round" />
        <path d={arc} fill="none" stroke={hex} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={length} strokeDashoffset={length * (1 - Math.max(0.001, shown / 100))}
          style={{ transition: 'stroke 300ms' }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="type-wide text-5xl leading-none font-semibold text-slate-50">{fmt(shown)}</p>
        <p className={`mt-1 text-sm font-medium ${text}`}>{label}</p>
      </div>
    </div>
  )
}

function Metric({ label, value, warn }: { label: string; value: ReactNode; warn?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-slate-400">{label}</dt>
      <dd className={`font-semibold tabular-nums ${warn ? 'text-amber-300' : 'text-slate-50'}`}>{value}</dd>
    </div>
  )
}

/** Supply bars on one shared scale, with a marker at what each region needs. */
function SupplyChart({ regions }: { regions: RegionReading[] }) {
  const max = Math.max(1, ...regions.flatMap((r) => [r.supplied, r.demand])) * 1.02
  return (
    <div className="flex grow flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-medium text-slate-100">Supply against demand</h3>
        <p className="flex items-center gap-4 text-sm text-slate-400">
          <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-4 rounded-r-sm bg-emerald-400" /> Supplied</span>
          <span className="flex items-center gap-1.5"><span aria-hidden className="h-4 w-0.5 bg-slate-100" /> Needed</span>
        </p>
      </div>
      <ul className="mt-3 flex max-h-96 grow flex-col justify-between gap-1">
        {regions.map((r) => {
          const text = `${REGION_NAME[r.id]}: ${fmt(r.supplied, 1)} GW supplied, ${fmt(r.demand, 1)} GW needed`
          return (
            <li key={r.id} title={text} className="group grid grid-cols-[6.75rem_1fr_7.25rem] items-center gap-3 rounded text-sm hover:bg-panel-raised">
              <span className="text-slate-300">{REGION_NAME[r.id]}</span>
              <span className="relative h-7">
                <span
                  className="absolute top-1.5 left-0 h-4 rounded-r-sm transition-[width,background-color] duration-300 group-hover:brightness-125"
                  style={{ width: `${(r.supplied / max) * 100}%`, background: REGION_STATUS[r.status].hex }}
                />
                <span
                  className="absolute top-0.5 h-6 w-0.5 bg-slate-100 shadow-[0_0_0_2px_var(--color-panel)] transition-[left] duration-300"
                  style={{ left: `${(r.demand / max) * 100}%` }}
                />
              </span>
              <span className="text-right text-slate-400 tabular-nums">
                <span className="font-medium text-slate-100">{fmt(r.supplied)}</span> of {fmt(r.demand)} GW
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function advice(s: GridSnapshot): { tone: 'ok' | 'warn' | 'bad'; text: string } {
  const names = (list: RegionReading[]) => list.map((r) => REGION_NAME[r.id]).join(', ')
  const out = s.regions.filter((r) => r.status === 'outage')
  const short = s.regions.filter((r) => r.status === 'short')
  const over = s.regions.filter((r) => r.status === 'surplus')
  if (out.length === s.regions.length)
    return { tone: 'bad', text: 'Global blackout. No region is getting enough power. Raise the sliders or auto-balance to restore supply.' }
  if (s.reserve < 0)
    return { tone: 'bad', text: 'You have promised more power than the grid can make, so every region gets less than its slider asks for.' }
  if (out.length > 0) return { tone: 'bad', text: `Blackouts in ${names(out)}. Raise supply there first.` }
  if (short.length > 0) return { tone: 'warn', text: `Not enough power for ${names(short)}.` }
  if (over.length > 0) return { tone: 'warn', text: `More power than needed in ${names(over)}. The extra is wasted.` }
  if (s.reserve < 0.08) return { tone: 'warn', text: 'Every region is supplied, but there is little spare capacity left.' }
  if (s.unserved >= 0.5)
    return { tone: 'ok', text: `Every region is close to what it needs. Auto-balance can cover the last ${fmt(s.unserved, 1)} GW.` }
  return { tone: 'ok', text: 'Every region is getting what it needs.' }
}

const ADVICE_STYLE = {
  ok: { icon: CircleCheck, style: 'bg-emerald-400/8 text-emerald-100', iconStyle: 'text-emerald-400' },
  warn: { icon: TriangleAlert, style: 'bg-amber-400/10 text-amber-100', iconStyle: 'text-amber-400' },
  bad: { icon: OctagonAlert, style: 'bg-rose-400/12 text-rose-100', iconStyle: 'text-rose-400' },
}

export function LoadBalancer({ simulation, selected }: { simulation: Simulation; selected: RegionId | null }) {
  const { sim, allocate, balance, chooseScenario, switching } = simulation
  const { snapshot } = sim
  const tip = advice(snapshot)
  const { icon: TipIcon, style, iconStyle } = ADVICE_STYLE[tip.tone]

  return (
    <div className="panel @container flex h-full flex-col p-4 sm:p-5">
      <PanelHeader title="Load balancer" note="Set how much power each region gets, as a share of what it needs. The mark on each slider is 100%.">
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <label className="flex min-w-0 grow items-center gap-2 text-sm text-slate-400">
            <span className="shrink-0">Scenario</span>
            <select value={sim.scenario} className={`grow ${selectStyle}`}
              onChange={(e) => {
                const next = SCENARIOS.find((s) => s.id === e.currentTarget.value)
                if (next) chooseScenario(next.id)
              }}>
              {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <button type="button" onClick={balance}
            className="flex h-11 grow items-center justify-center gap-2 rounded-lg bg-violet-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-400 hover:text-slate-950 md:h-10">
            <Scale size={16} aria-hidden /> Auto-balance
          </button>
        </div>
      </PanelHeader>

      <p role="status" className={`mt-4 flex min-h-11 items-start gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors ${style}`}>
        <TipIcon size={18} aria-hidden className={`mt-px shrink-0 ${iconStyle}`} /> {tip.text}
      </p>

      <div className="mt-4 grid grow gap-x-10 gap-y-6 @4xl:grid-cols-[1fr_17rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="grid gap-x-10 gap-y-1 @xl:grid-cols-2">
            {snapshot.regions.map((r) => (
              <RegionSlider key={r.id} reading={r} allocation={sim.allocations[r.id]} selected={selected === r.id}
                onChange={(value) => allocate(r.id, value)} />
            ))}
          </div>
          <SupplyChart regions={snapshot.regions} />
        </div>

        <div className="order-first border-line @4xl:order-none @4xl:border-l @4xl:pl-8">
          <h3 className="mb-3 font-medium text-slate-100">System stability</h3>
          <div className="grid items-center gap-6 @md:grid-cols-2 @4xl:grid-cols-1">
            {switching ? <Skeleton className="mx-auto aspect-[200/112] w-full max-w-64" /> : (
              <StabilityGauge value={snapshot.stability} status={snapshot.status} />
            )}
            <dl className="divide-y divide-line">
              <Metric label="Frequency" value={`${fmt(snapshot.frequency, 2)} Hz`} warn={Math.abs(snapshot.frequency - 50) > 0.1} />
              <Metric label="Spare capacity" value={`${signed(snapshot.reserve * 100)}%`} warn={snapshot.reserve < 0.08} />
              <Metric label="Unmet demand" value={`${fmt(snapshot.unserved, 1)} GW`} warn={snapshot.unserved > 0.05 * snapshot.demand} />
              <Metric label="Battery charge" value={`${fmt(snapshot.storageCharge * 100)}%`} warn={snapshot.storageCharge < 0.15} />
            </dl>
          </div>
        </div>
      </div>
    </div>
  )
}
