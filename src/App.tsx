import { useCallback, useState } from 'react'
import { OctagonAlert } from 'lucide-react'
import { ErrorBoundary } from './components/ErrorBoundary'
import { EventLog } from './components/EventLog'
import { Header } from './components/Header'
import { KpiCards } from './components/KpiCards'
import { LoadBalancer } from './components/LoadBalancer'
import { PowerFlow } from './components/PowerFlow'
import { Drawer, Sidebar } from './components/Sidebar'
import { WorldMap } from './components/WorldMap'
import { useActiveSection } from './hooks/useActiveSection'
import { useSimulation } from './hooks/useSimulation'
import { NO_FILTERS, type EventFilters } from './sim/filterEvents'
import type { RegionId } from './sim/types'

const SECTIONS = ['overview', 'power-flow', 'load-balancer', 'events'] as const

export default function App() {
  const simulation = useSimulation()
  const { sim, running, switching, halted, restart } = simulation
  const active = useActiveSection(SECTIONS)
  const [collapsed, setCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [selected, setSelected] = useState<RegionId | null>(null)
  const [filters, setFilters] = useState<EventFilters>(NO_FILTERS)
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  const showEvents = useCallback((region: RegionId) => {
    setFilters({ ...NO_FILTERS, region })
    document.getElementById('events')?.scrollIntoView()
  }, [])

  return (
    <div className="flex min-h-dvh">
      <a href="#overview" className="sr-only z-50 rounded-lg bg-slate-100 px-4 py-3 text-slate-950 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to dashboard
      </a>
      <Sidebar simulation={simulation} active={active} collapsed={collapsed} onCollapse={() => setCollapsed((c) => !c)} />
      <Drawer simulation={simulation} active={active} open={menuOpen} onClose={closeMenu} />

      <div className="min-w-0 flex-1">
        <Header simulation={simulation} onMenu={() => setMenuOpen(true)} />

        <main className="mx-auto max-w-[150rem] space-y-6 px-3 py-6 sm:px-5 lg:px-6">
          {halted && (
            <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-rose-400/12 px-4 py-3 text-rose-100">
              <OctagonAlert size={20} aria-hidden className="text-rose-400" />
              <p className="grow text-sm">The simulation hit a repeated error and stopped. The last good readings are shown.</p>
              <button type="button" onClick={restart} className="h-11 rounded-lg bg-rose-100 px-4 text-sm font-semibold text-rose-950 hover:bg-white">
                Restart simulation
              </button>
            </div>
          )}

          <div className="grid gap-6 min-[1900px]:grid-cols-12">
            <section id="overview" aria-label="Grid status" className="min-w-0 space-y-4 min-[1900px]:col-span-7">
              <div>
                <h1 className="type-wide text-2xl leading-tight font-semibold text-balance text-slate-50 sm:text-3xl">
                  Six regions, one grid, powered by whatever the sun and wind allow
                </h1>
                <p className="mt-1.5 max-w-[80ch] text-pretty text-slate-400">
                  A simulated smart city network. Move the sliders, trigger a heatwave, or let auto-balance handle it.
                </p>
              </div>
              <ErrorBoundary name="Grid status">
                <KpiCards sim={sim} loading={switching} />
              </ErrorBoundary>
              <ErrorBoundary name="World map">
                <WorldMap sim={sim} running={running} selected={selected} onSelect={setSelected} onShowEvents={showEvents} />
              </ErrorBoundary>
            </section>

            <section id="power-flow" aria-label="Power flow" className="min-w-0 min-[1900px]:col-span-5">
              <ErrorBoundary name="Power flow"><PowerFlow sim={sim} loading={switching} /></ErrorBoundary>
            </section>

            <section id="load-balancer" aria-label="Load balancer" className="min-w-0 min-[1900px]:col-span-6">
              <ErrorBoundary name="Load balancer"><LoadBalancer simulation={simulation} selected={selected} /></ErrorBoundary>
            </section>

            <section id="events" aria-label="Event log" className="min-w-0 min-[1900px]:col-span-6">
              <ErrorBoundary name="Event log">
                <EventLog events={sim.events} now={sim.t} running={running} loading={switching} filters={filters} onFilters={setFilters} />
              </ErrorBoundary>
            </section>
          </div>

          <footer className="pb-4 text-sm text-slate-400">
            All readings are simulated in your browser. Sunline is not connected to a real power network.
          </footer>
        </main>
      </div>
    </div>
  )
}
