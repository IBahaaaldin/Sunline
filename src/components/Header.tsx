import { Menu } from 'lucide-react'
import type { Simulation } from '../hooks/useSimulation'
import { REGION_NAME } from '../sim/config'
import type { GridSnapshot } from '../sim/types'
import { fmt, fmtDate, fmtTime, signed } from '../lib/format'
import { GRID_STATUS, REGION_STATUS } from '../lib/status'
import { Logo } from './Logo'

function RunSwitch({ running, onToggle }: { running: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={running}
      aria-label="Run simulation"
      onClick={onToggle}
      className="group flex h-11 shrink-0 items-center gap-2 rounded-lg sm:gap-3 sm:pl-2 text-sm font-medium text-slate-200"
    >
      <span className="hidden sm:inline">Run simulation</span>
      <span className="max-[359px]:hidden sm:hidden">{running ? 'Running' : 'Paused'}</span>
      <span className="relative h-7 w-12 rounded-full bg-slate-700 transition-colors group-aria-checked:bg-emerald-500">
        <span className="absolute top-1 left-1 size-5 rounded-full bg-white transition-transform group-aria-checked:translate-x-5" />
      </span>
    </button>
  )
}

function tickerItems(s: GridSnapshot) {
  const storage =
    Math.abs(s.storagePower) < 1
      ? 'idle'
      : `${s.storagePower > 0 ? 'discharging' : 'charging'} at ${fmt(Math.abs(s.storagePower))} GW`
  return [
    { label: 'Frequency', value: `${fmt(s.frequency, 2)} Hz`, hex: GRID_STATUS[s.status].hex },
    ...s.regions.map((r) => ({
      label: REGION_NAME[r.id],
      value: `${fmt(r.supplied)} GW, ${REGION_STATUS[r.status].label.toLowerCase()}`,
      hex: REGION_STATUS[r.status].hex,
    })),
    { label: 'Batteries', value: `${fmt(s.storageCharge * 100)}%, ${storage}`, hex: '#22d3ee' },
    { label: 'Spare capacity', value: `${signed(s.reserve * 100)}%`, hex: s.reserve < 0.05 ? '#fb7185' : '#34d399' },
    { label: 'Links in use', value: `${s.flows.length}`, hex: '#22d3ee' },
  ]
}

function Ticker({ snapshot, running }: { snapshot: GridSnapshot; running: boolean }) {
  const items = tickerItems(snapshot)
  return (
    <div className="group overflow-hidden border-t border-line" aria-label="Live system status" role="region">
      <div
        className="ticker-track flex w-max animate-ticker group-hover:[animation-play-state:paused]"
        style={running ? undefined : { animationPlayState: 'paused' }}
      >
        {/* The second copy makes the loop seamless and is hidden from screen readers. */}
        {[false, true].map((copy) => (
          <ul key={String(copy)} aria-hidden={copy} className="flex shrink-0">
            {items.map((item) => (
              <li key={item.label} className="flex h-9 items-center gap-2 pr-8 text-sm whitespace-nowrap first:pl-4">
                <span className="size-1.5 rounded-full" style={{ background: item.hex }} />
                <span className="text-slate-400">{item.label}</span>
                <span className="font-medium text-slate-100 tabular-nums">{item.value}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  )
}

export function Header({ simulation, onMenu }: { simulation: Simulation; onMenu: () => void }) {
  const { sim, running, toggle } = simulation
  const status = GRID_STATUS[sim.snapshot.status]
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-slate-950/95 backdrop-blur-sm">
      <div className="flex h-15 items-center gap-3 px-3 sm:px-5 lg:px-6">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          className="grid size-11 place-items-center rounded-lg text-slate-300 hover:bg-slate-900 lg:hidden"
        >
          <Menu size={22} aria-hidden />
        </button>
        <span className="lg:hidden"><Logo size={26} /></span>

        <p className="flex items-center gap-2 text-sm font-medium" role="status">
          <span className="relative flex size-2.5">
            {running && <span className={`absolute inset-0 animate-ping rounded-full opacity-60 ${status.dot}`} />}
            <span className={`relative size-2.5 rounded-full ${status.dot}`} />
          </span>
          <span className="sr-only sm:not-sr-only">Grid</span>
          <span className={status.text}>{status.label}</span>
        </p>

        <p className="ml-auto text-right text-sm leading-tight text-slate-400 sm:flex sm:items-baseline sm:gap-2">
          <span className="hidden sm:inline">{fmtDate(sim.t)}</span>
          <time dateTime={new Date(sim.t).toISOString()} className="font-semibold text-slate-100 tabular-nums">
            {fmtTime(sim.t)}
          </time>{' '}
          <abbr title="Coordinated Universal Time" className="no-underline">UTC</abbr>
        </p>
        <span className="hidden h-6 w-px bg-line sm:block" />
        <RunSwitch running={running} onToggle={toggle} />
      </div>
      <Ticker snapshot={sim.snapshot} running={running} />
    </header>
  )
}
