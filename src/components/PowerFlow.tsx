import { useMemo, useState } from 'react'
import { Check, ChartSpline, Table2 } from 'lucide-react'
import {
  Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps,
} from 'recharts'
import { usePulse } from '../hooks/usePulse'
import { fmt, fmtTime } from '../lib/format'
import { SOURCES, SOURCE_IDS } from '../sim/config'
import type { HistoryPoint, SimState, SourceId } from '../sim/types'
import { PanelHeader, Segmented, Skeleton } from './ui'

const HOUR = 3_600_000
const GENERATION = '#10b981'
const CONSUMPTION = '#cbd5e1'

type View = 'total' | 'source' | 'table'
type Row = HistoryPoint & { generation: number; band: [number, number] }

function niceDomain(rows: Row[], keys: readonly (keyof HistoryPoint | 'generation')[], fromZero: boolean): { domain: [number, number]; ticks: number[] } {
  const values = rows.flatMap((row) => keys.map((key) => row[key]))
  const spread = Math.max(...values) - (fromZero ? 0 : Math.min(...values))
  const step = spread > 400 ? 100 : 50
  const low = fromZero ? 0 : Math.max(0, Math.floor((Math.min(...values) - 15) / step) * step)
  const high = Math.max(low + step, Math.ceil((Math.max(...values) + 10) / step) * step)
  return { domain: [low, high], ticks: ticksBetween(low, high, step) }
}

const ticksBetween = (start: number, end: number, step: number) => {
  const ticks: number[] = []
  for (let t = Math.ceil(start / step) * step; t <= end; t += step) ticks.push(t)
  return ticks
}

function LineKey({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-0.5 w-4 shrink-0 rounded-full" style={{ background: color }} />
}

function ChartTooltip({ active, payload, view, sources }: TooltipContentProps & { view: View; sources: SourceId[] }) {
  const row = payload?.[0]?.payload as Row | undefined
  if (!active || !row) return null
  const gap = row.generation - row.demand
  const lines =
    view === 'source'
      ? sources.map((id) => ({ label: SOURCES[id].label, color: SOURCES[id].color, value: row[id] }))
      : [{ label: 'Generation', color: GENERATION, value: row.generation }]
  return (
    <div className="min-w-48 rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm shadow-xl">
      <p className="mb-2 text-slate-400">{fmtTime(row.t)} UTC</p>
      <ul className="space-y-1">
        {[...lines, { label: 'Consumption', color: CONSUMPTION, value: row.demand }].map((line) => (
          <li key={line.label} className="flex items-center gap-2">
            <LineKey color={line.color} />
            <span className="font-semibold text-slate-50 tabular-nums">{fmt(line.value, 1)} GW</span>
            <span className="text-slate-400">{line.label}</span>
          </li>
        ))}
      </ul>
      {view === 'total' && sources.length === SOURCE_IDS.length && (
        <p className="mt-2 border-t border-slate-800 pt-2 text-slate-400">
          {fmt(Math.abs(gap), 1)} GW {gap >= 0 ? 'left over' : 'short'}
        </p>
      )}
    </div>
  )
}

export function PowerFlow({ sim, loading }: { sim: SimState; loading: boolean }) {
  const [enabled, setEnabled] = useState<Record<SourceId, boolean>>({ solar: true, wind: true, hydro: true, nuclear: true })
  const [view, setView] = useState<View>('total')
  const [range, setRange] = useState(24)
  const [filtering, startFiltering] = usePulse(280)

  const sources = useMemo(() => SOURCE_IDS.filter((id) => enabled[id]), [enabled])
  const allOn = sources.length === SOURCE_IDS.length
  const rows = useMemo(
    () =>
      sim.history
        .filter((p) => p.t >= sim.t - range * HOUR)
        .map((p): Row => {
          const generation = sources.reduce((sum, id) => sum + p[id], 0)
          return { ...p, generation, band: [Math.min(generation, p.demand), Math.max(generation, p.demand)] }
        }),
    [sim.history, sim.t, range, sources],
  )

  const change = (update: () => void) => {
    update()
    startFiltering()
  }
  const showAll = () => change(() => setEnabled({ solar: true, wind: true, hydro: true, nuclear: true }))

  const axis = niceDomain(rows, view === 'source' ? [...sources, 'demand'] : ['generation', 'demand'], view === 'source' || !allOn)
  const ticks = ticksBetween(sim.t - range * HOUR, sim.t, (range === 24 ? 3 : range === 12 ? 2 : 1) * HOUR)
  const current = rows.at(-1)

  return (
    <div className="panel @container flex h-full flex-col p-4 sm:p-5">
      <PanelHeader title="Power flow" note={`Generation against consumption over the last ${range} hours.`}>
        <div className="flex flex-wrap gap-2">
          <Segmented
            label="Time range" value={range} onChange={(v) => change(() => setRange(v))}
            options={[{ value: 6, label: '6 h' }, { value: 12, label: '12 h' }, { value: 24, label: '24 h' }]}
          />
          <Segmented
            label="Chart view" value={view} onChange={(v) => change(() => setView(v))}
            options={[
              { value: 'total', label: <><ChartSpline size={15} aria-hidden /> Total</> },
              { value: 'source', label: 'By source' },
              { value: 'table', label: <><Table2 size={15} aria-hidden /> Table</> },
            ]}
          />
        </div>
      </PanelHeader>

      <div role="group" aria-label="Energy sources" className="mt-4 grid gap-2 @min-[19rem]:grid-cols-2 @2xl:grid-cols-4">
        {SOURCE_IDS.map((id) => {
          const { label, color } = SOURCES[id]
          return (
            <button
              key={id}
              type="button"
              aria-pressed={enabled[id]}
              onClick={() => change(() => setEnabled((e) => ({ ...e, [id]: !e[id] })))}
              className="group flex h-12 items-center gap-2 sm:gap-2.5 rounded-lg border border-line px-2.5 text-left sm:px-3 text-sm text-slate-400 transition-colors hover:border-slate-600 aria-pressed:bg-panel-raised aria-pressed:text-slate-100"
            >
              <span
                className="grid size-5 shrink-0 place-items-center rounded border-2 transition-colors"
                style={{ borderColor: color, background: enabled[id] ? color : 'transparent' }}
              >
                {enabled[id] && <Check size={13} strokeWidth={3.5} className="text-white" aria-hidden />}
              </span>
              <span className="font-medium">{label}</span>
              <span className="ml-auto whitespace-nowrap text-slate-400 tabular-nums">{fmt(sim.snapshot.sources[id])} GW</span>
            </button>
          )
        })}
      </div>

      {current && view !== 'table' && sources.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-300">
          {view === 'total' ? (
            <li className="flex items-center gap-2">
              <LineKey color={GENERATION} />
              {allOn ? 'Generation' : `Generation from ${sources.map((id) => SOURCES[id].label.toLowerCase()).join(' and ')}`}
              <strong className="font-semibold text-slate-50 tabular-nums">{fmt(current.generation, 1)} GW</strong>
            </li>
          ) : (
            sources.map((id) => (
              <li key={id} className="flex items-center gap-2"><LineKey color={SOURCES[id].color} />{SOURCES[id].label}</li>
            ))
          )}
          <li className="flex items-center gap-2">
            <LineKey color={CONSUMPTION} /> Consumption
            <strong className="font-semibold text-slate-50 tabular-nums">{fmt(current.demand, 1)} GW</strong>
          </li>
          {view === 'total' && allOn && (
            <li className="flex items-center gap-2 text-slate-400">
              <span aria-hidden className="h-3 w-4 rounded-xs bg-cyan-400/25" /> Surplus or shortfall, eased by batteries
            </li>
          )}
        </ul>
      )}

      <div className="relative mt-3 h-72 grow sm:h-80">
        {sources.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 rounded-lg border border-line text-center">
            <p className="text-slate-300">No energy sources selected.</p>
            <button type="button" onClick={showAll}
              className="h-11 rounded-lg bg-slate-800 px-4 text-sm font-medium text-slate-100 hover:bg-slate-700">
              Show all sources
            </button>
          </div>
        ) : view === 'table' ? (
          <HourlyTable rows={rows} sources={sources} />
        ) : (
          <div className={`h-full transition-opacity duration-200 ${loading || filtering ? 'opacity-25' : ''}`}>
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 320 }}>
              <ComposedChart data={rows} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}
                aria-label="Line chart of generation and consumption in gigawatts. Switch to the table view for exact values.">
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey="t" type="number" scale="time" domain={[sim.t - range * HOUR, sim.t]} ticks={ticks}
                  tickFormatter={fmtTime} tickLine={false} axisLine={{ stroke: '#334155' }} minTickGap={16}
                  tick={{ fill: '#94a3b8', fontSize: 12 }} dy={6} />
                <YAxis domain={axis.domain} ticks={axis.ticks} width={56} tickLine={false} axisLine={false} interval={0}
                  tickFormatter={(v: number) => (v === axis.domain[1] ? `${fmt(v)}\u00a0GW` : fmt(v))}
                  tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip isAnimationActive={false} cursor={{ stroke: '#64748b', strokeWidth: 1 }}
                  content={(props) => <ChartTooltip {...props} view={view} sources={sources} />} />
                {view === 'total' && allOn && (
                  <Area dataKey="band" stroke="none" fill="#22d3ee" fillOpacity={0.2} isAnimationActive={false} activeDot={false} />
                )}
                <Line dataKey="demand" stroke={CONSUMPTION} strokeWidth={2} dot={false} isAnimationActive={false}
                  activeDot={{ r: 5, stroke: '#0b1222', strokeWidth: 2 }} />
                {view === 'total' ? (
                  <Line dataKey="generation" stroke={GENERATION} strokeWidth={2.5} dot={false} isAnimationActive={false}
                    activeDot={{ r: 5, stroke: '#0b1222', strokeWidth: 2 }} />
                ) : (
                  sources.map((id) => (
                    <Line key={id} dataKey={id} stroke={SOURCES[id].color} strokeWidth={2} dot={false}
                      isAnimationActive={false} activeDot={{ r: 5, stroke: '#0b1222', strokeWidth: 2 }} />
                  ))
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
        {(loading || filtering) && view !== 'table' && sources.length > 0 && (
          <Skeleton className="pointer-events-none absolute inset-x-13 top-2 bottom-8 opacity-40" />
        )}
      </div>
    </div>
  )
}

function HourlyTable({ rows, sources }: { rows: Row[]; sources: SourceId[] }) {
  // Newest first, one row per hour plus the live reading.
  const hour = (row?: Row) => Math.floor((row?.t ?? 0) / HOUR)
  const hourly = rows.filter((r, i) => i === rows.length - 1 || hour(r) !== hour(rows[i - 1])).reverse()
  return (
    <div className="absolute inset-0 overflow-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Hourly power table">
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="sticky top-0 bg-panel-raised text-slate-300">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">Time (UTC)</th>
            {sources.map((id) => <th key={id} scope="col" className="px-3 py-2.5 font-medium">{SOURCES[id].label}</th>)}
            <th scope="col" className="px-3 py-2.5 font-medium">Generation</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Consumption</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {hourly.map((r) => (
            <tr key={r.t}>
              <th scope="row" className="px-3 py-2 text-left font-normal text-slate-300">{fmtTime(r.t)}</th>
              {sources.map((id) => <td key={id} className="px-3 py-2">{fmt(r[id], 1)}</td>)}
              <td className="px-3 py-2 text-slate-100">{fmt(r.generation, 1)}</td>
              <td className="px-3 py-2 text-slate-100">{fmt(r.demand, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
