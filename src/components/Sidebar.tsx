import { useEffect, useRef, type ReactNode } from 'react'
import {
  ChartSpline, Globe, PanelLeftClose, PanelLeftOpen, RotateCcw, ScrollText, SlidersHorizontal, X,
} from 'lucide-react'
import { SPEEDS } from '../sim/config'
import type { Simulation } from '../hooks/useSimulation'
import { Logo } from './Logo'
import { Segmented } from './ui'

const NAV = [
  { id: 'overview', label: 'Grid status', icon: Globe },
  { id: 'power-flow', label: 'Power flow', icon: ChartSpline },
  { id: 'load-balancer', label: 'Load balancer', icon: SlidersHorizontal },
  { id: 'events', label: 'Event log', icon: ScrollText },
] as const

interface NavProps {
  simulation: Simulation
  active: string
  compact?: boolean
  onNavigate?: () => void
}

function NavContent({ simulation, active, compact = false, onNavigate }: NavProps) {
  return (
    <>
      <nav aria-label="Modules" className="mt-6">
        <ul className="space-y-1">
          {NAV.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                title={compact ? label : undefined}
                aria-label={compact ? label : undefined}
                aria-current={active === id ? 'true' : undefined}
                onClick={onNavigate}
                className={`flex h-11 items-center gap-3 rounded-lg text-sm font-medium text-slate-400 transition-colors hover:bg-slate-900 hover:text-slate-100 aria-[current]:bg-slate-800/80 aria-[current]:text-slate-50 ${compact ? 'justify-center' : 'px-3'}`}
              >
                <Icon size={18} aria-hidden />
                {!compact && label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto space-y-3 border-t border-line pt-4">
        {!compact && (
          <div>
            <p className="mb-2 text-sm text-slate-400">Simulation speed</p>
            <Segmented
              label="Simulation speed"
              className="w-full"
              options={SPEEDS.map((s, i) => ({ value: i, label: s.label, title: s.hint }))}
              value={simulation.speed}
              onChange={simulation.setSpeed}
            />
            <p className="mt-2 text-xs text-slate-400">{(SPEEDS[simulation.speed] ?? SPEEDS[0]).hint}</p>
          </div>
        )}
        <button
          type="button"
          onClick={simulation.restart}
          title="Start again from the current time"
          aria-label="Reset simulation"
          className={`flex h-11 w-full items-center gap-3 rounded-lg text-sm font-medium text-slate-400 hover:bg-slate-900 hover:text-slate-100 ${compact ? 'justify-center' : 'px-3'}`}
        >
          <RotateCcw size={18} aria-hidden />
          {!compact && 'Reset simulation'}
        </button>
      </div>
    </>
  )
}

const Wordmark = () => <span className="type-wide text-lg font-bold text-slate-50">Sunline</span>

interface SidebarProps extends Omit<NavProps, 'compact' | 'onNavigate'> {
  collapsed: boolean
  onCollapse: () => void
}

export function Sidebar({ collapsed, onCollapse, ...nav }: SidebarProps) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <aside
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line p-3 transition-[width] duration-200 lg:flex ${collapsed ? 'w-17' : 'w-60'}`}
    >
      <div className={`flex h-10 items-center ${collapsed ? 'justify-center' : 'gap-2.5 px-2'}`}>
        <Logo />
        {!collapsed && <Wordmark />}
      </div>
      <NavContent {...nav} compact={collapsed} />
      <button
        type="button"
        onClick={onCollapse}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        className={`flex h-11 items-center gap-3 rounded-lg text-sm font-medium text-slate-400 hover:bg-slate-900 hover:text-slate-100 ${collapsed ? 'justify-center' : 'px-3'}`}
      >
        <ToggleIcon size={18} aria-hidden />
        {!collapsed && 'Collapse'}
      </button>
    </aside>
  )
}

interface DrawerProps extends Omit<NavProps, 'compact' | 'onNavigate'> {
  open: boolean
  onClose: () => void
}

/** Mobile navigation. The native dialog handles focus trapping, Escape and the inert page behind it. */
export function Drawer({ open, onClose, ...nav }: DrawerProps): ReactNode {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
    document.documentElement.style.overflow = open ? 'hidden' : ''
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label="Navigation"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="drawer m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-line bg-slate-950 text-slate-300 lg:hidden"
    >
      <div className="flex h-full flex-col p-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5"><Logo /><Wordmark /></span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="grid size-11 place-items-center rounded-lg text-slate-400 hover:bg-slate-900 hover:text-slate-100"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <NavContent {...nav} onNavigate={onClose} />
      </div>
    </dialog>
  )
}
