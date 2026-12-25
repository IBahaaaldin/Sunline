import { useEffect, useMemo, useRef, useState } from 'react'
import { ListFilter, Moon, Sun, X } from 'lucide-react'
import { LAND_COLS, LAND_ROWS } from '../data/landMask'
import { fmt } from '../lib/format'
import {
  LON_MAX, LON_MIN, MAP_ASPECT, MAP_H, MAP_W, projectX, projectY, rowToY, yToLat,
} from '../lib/projection'
import { REGION_STATUS } from '../lib/status'
import { REGIONS, REGION_NAME } from '../sim/config'
import { subsolarPoint, sunElevation, terminatorLatitude } from '../sim/solar'
import type { Flow, RegionId, SimState } from '../sim/types'

const STEP = (LON_MAX - LON_MIN) / LAND_COLS

/** Every land dot as map fractions plus its coordinates, unpacked once from the bitmask. */
const DOTS = LAND_ROWS.flatMap((row, r) => {
  const y = rowToY(r, STEP)
  const lat = yToLat(y)
  return Array.from({ length: LAND_COLS }, (_, c) => c)
    .filter((c) => (parseInt(row[c >> 2] ?? '0', 16) >> (3 - (c % 4))) & 1)
    .map((c) => {
      const lon = LON_MIN + (c + (r % 2 ? 0.75 : 0.25)) * STEP
      return { x: projectX(lon), y, lon, lat, sparse: r % 2 === 0 && c % 2 === 0 }
    })
})

// Night to full daylight. Dots are grouped by shade, so each shade is one canvas path.
const SHADES = ['#293855', '#334463', '#475872', '#73829a', '#a3b0c2', '#ced7e2', '#eef2f7']
const shadeFor = (elevation: number) =>
  Math.max(0, Math.min(SHADES.length - 1, Math.floor((elevation + 0.14) / 0.075)))

function drawLand(canvas: HTMLCanvasElement, width: number, t: number) {
  const height = width / MAP_ASPECT
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(ratio, ratio)

  const sun = subsolarPoint(t)
  // On phones the full grid would blur into a solid shape, so use a quarter of it.
  const sparse = width < 560
  const radius = ((width / LAND_COLS) * (sparse ? 2 : 1)) * 0.33
  const groups = SHADES.map(() => new Path2D())
  for (const dot of DOTS) {
    if (sparse && !dot.sparse) continue
    const path = groups[shadeFor(sunElevation(dot.lon, dot.lat, sun))]!
    const x = dot.x * width
    const y = dot.y * height
    path.moveTo(x + radius, y)
    path.arc(x, y, radius, 0, Math.PI * 2)
  }
  groups.forEach((path, i) => {
    ctx.fillStyle = SHADES[i]!
    ctx.fill(path)
  })
}

function sunlinePath(t: number): string {
  const sun = subsolarPoint(t)
  const points: string[] = []
  for (let lon = LON_MIN; lon <= LON_MAX; lon += 2) {
    points.push(`${(projectX(lon) * MAP_W).toFixed(1)},${(projectY(terminatorLatitude(lon, sun)) * MAP_H).toFixed(1)}`)
  }
  return `M${points.join('L')}`
}

const HUBS = Object.fromEntries(
  REGIONS.map((r) => [r.id, { x: projectX(r.lon) * MAP_W, y: projectY(r.lat) * MAP_H }]),
) as Record<RegionId, { x: number; y: number }>

function flowPath({ from, to }: Flow): string {
  const a = HUBS[from]
  const b = HUBS[to]
  const lift = Math.hypot(b.x - a.x, b.y - a.y) * 0.22
  return `M${a.x},${a.y} Q${(a.x + b.x) / 2},${(a.y + b.y) / 2 - lift} ${b.x},${b.y}`
}

interface WorldMapProps {
  sim: SimState
  running: boolean
  selected: RegionId | null
  onSelect: (id: RegionId | null) => void
  onShowEvents: (id: RegionId) => void
}

export function WorldMap({ sim, running, selected, onSelect, onShowEvents }: WorldMapProps) {
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (canvas.current && width > 0) drawLand(canvas.current, width, sim.t)
  }, [width, sim.t])

  const sunline = useMemo(() => sunlinePath(sim.t), [sim.t])
  const { regions, flows } = sim.snapshot

  return (
    <div className="panel overflow-hidden">
      <div className="relative">
        <div ref={frame} className="relative w-full" style={{ aspectRatio: MAP_ASPECT }}>
          <canvas ref={canvas} className="absolute inset-0 size-full" role="img"
            aria-label="World map. Land in daylight is bright, land at night is dark." />
          <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="absolute inset-0 size-full overflow-hidden" aria-hidden>
            <path d={sunline} fill="none" stroke="var(--color-solar)" strokeWidth="1.5" strokeOpacity="0.85"
              vectorEffect="non-scaling-stroke" />
            {REGIONS.flatMap((r) => r.cities.map((c) => (
              <circle key={c.name} cx={projectX(c.lon) * MAP_W} cy={projectY(c.lat) * MAP_H} r="2.4" fill="#34d399" />
            )))}
            {flows.map((flow) => {
              const dim = selected && flow.from !== selected && flow.to !== selected
              const weight = Math.min(4, 1.2 + flow.gw / 14)
              const d = flowPath(flow)
              return (
                <g key={`${flow.from}-${flow.to}`} className="transition-opacity duration-300" opacity={dim ? 0.12 : 1}>
                  <path d={d} fill="none" stroke="#22d3ee" strokeOpacity="0.28" strokeWidth={weight} vectorEffect="non-scaling-stroke" />
                  <path d={d} fill="none" stroke="#67e8f9" strokeWidth={weight} strokeDasharray="4 10" strokeLinecap="round"
                    vectorEffect="non-scaling-stroke" className="animate-flow"
                    style={running ? undefined : { animationPlayState: 'paused' }} />
                </g>
              )
            })}
          </svg>

          {regions.map((r) => {
            const hub = HUBS[r.id]
            const status = REGION_STATUS[r.status]
            const active = selected === r.id
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                aria-label={`${REGION_NAME[r.id]}: ${status.label}, ${fmt(r.supplied)} of ${fmt(r.demand)} gigawatts`}
                onClick={() => onSelect(active ? null : r.id)}
                className="group absolute grid size-11 -translate-1/2 place-items-center rounded-full"
                style={{ left: `${(hub.x / MAP_W) * 100}%`, top: `${(hub.y / MAP_H) * 100}%` }}
              >
                <span
                  className="size-4 rounded-full border-[3px] border-slate-950 ring-2 transition-transform group-hover:scale-125 group-aria-pressed:scale-125"
                  style={{ background: status.hex, '--tw-ring-color': active ? '#f8fafc' : status.hex } as React.CSSProperties}
                />
                <span className="pointer-events-none absolute top-8.5 hidden rounded-md bg-slate-950/90 px-2 py-1 text-xs leading-tight whitespace-nowrap text-slate-100 md:block">
                  {REGION_NAME[r.id]} <span className="text-slate-400 tabular-nums">{fmt(r.supplied)} GW</span>
                </span>
              </button>
            )
          })}
        </div>

        {selected && <RegionCard sim={sim} id={selected} onClose={() => onSelect(null)} onShowEvents={onShowEvents} />}
      </div>

      <ul className="flex flex-wrap gap-x-6 gap-y-1.5 border-t border-line px-4 py-3 text-sm text-slate-400 sm:px-5">
        <li className="flex items-center gap-2">
          <svg width="18" height="6" aria-hidden><path d="M0 3h18" stroke="var(--color-solar)" strokeWidth="2" /></svg>
          Edge of daylight, moving west
        </li>
        <li className="flex items-center gap-2">
          <svg width="18" height="6" aria-hidden><path d="M1 3h18" stroke="#67e8f9" strokeWidth="2.5" strokeDasharray="3 5" strokeLinecap="round" /></svg>
          Power moving between regions
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-emerald-400" /> Smart city
        </li>
        <li className="text-slate-300 lg:ml-auto">Select a region for its details</li>
      </ul>
    </div>
  )
}

interface RegionCardProps {
  sim: SimState
  id: RegionId
  onClose: () => void
  onShowEvents: (id: RegionId) => void
}

function RegionCard({ sim, id, onClose, onShowEvents }: RegionCardProps) {
  const region = sim.snapshot.regions.find((r) => r.id === id)
  if (!region) return null
  const status = REGION_STATUS[region.status]
  const imports = sim.snapshot.flows.filter((f) => f.to === id).reduce((sum, f) => sum + f.gw, 0)
  const exports = sim.snapshot.flows.filter((f) => f.from === id).reduce((sum, f) => sum + f.gw, 0)
  const DayIcon = region.daylight > 0 ? Sun : Moon
  const rows = [
    ['Needs', `${fmt(region.demand, 1)} GW`],
    ['Receives', `${fmt(region.supplied, 1)} GW`],
    ['Generates locally', `${fmt(region.generated, 1)} GW`],
    exports >= imports ? ['Sends out', `${fmt(exports, 1)} GW`] : ['Brings in', `${fmt(imports, 1)} GW`],
  ] as const

  return (
    <div className="border-t border-line bg-panel-raised p-4 md:absolute md:bottom-4 md:left-4 md:w-64 md:rounded-lg md:border">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-50">{REGION_NAME[id]}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm">
            <span className={status.text}>{status.label}</span>
            <span className="ml-2 flex items-center gap-1 text-slate-400">
              <DayIcon size={14} aria-hidden /> {region.daylight > 0 ? 'Daytime' : 'Night'}
            </span>
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close region details"
          className="-mt-2 -mr-2 grid size-11 place-items-center rounded-lg text-slate-400 hover:text-slate-100 md:size-9">
          <X size={18} aria-hidden />
        </button>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-slate-400">{label}</dt>
            <dd className="font-medium text-slate-100 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={() => onShowEvents(id)}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-800 text-sm font-medium text-slate-100 hover:bg-slate-700 md:h-9">
        <ListFilter size={15} aria-hidden /> Show its events
      </button>
    </div>
  )
}
