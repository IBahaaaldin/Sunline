import { ArrowDown, ArrowUp, CircuitBoard, Gauge, Leaf, Minus, Zap, type LucideIcon } from 'lucide-react'
import { useTween } from '../hooks/useTween'
import { fmt, fmtShortDate, signed } from '../lib/format'
import { SOURCE_IDS, TOTAL_NODES } from '../sim/config'
import type { HistoryPoint, SimState } from '../sim/types'
import { Sparkline } from './Sparkline'
import { Skeleton } from './ui'

interface CardProps {
  icon: LucideIcon
  label: string
  value: number
  digits: 0 | 1 | 2
  unit?: string
  color: string
  /** Change over the last hour, already in display units. */
  change: number
  changeText: string
  /** False when a change says nothing about good or bad. */
  judged?: boolean
  trend: number[]
  note: string
  loading: boolean
}

function KpiCard(props: CardProps) {
  const { icon: Icon, label, value, digits, unit, color, change, changeText, judged = true, trend, note, loading } = props
  const shown = useTween(value)
  const flat = !/[1-9]/.test(changeText)
  const TrendIcon = flat ? Minus : change > 0 ? ArrowUp : ArrowDown
  const tone = flat || !judged ? 'text-slate-300' : change > 0 ? 'text-emerald-300' : 'text-amber-300'

  return (
    <article className="panel @container flex flex-col p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-slate-300">
        <Icon size={16} style={{ color }} aria-hidden /> {label}
      </h3>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-3/4 sm:h-9" />
      ) : (
        <p className="type-wide mt-3 text-2xl leading-8 font-semibold whitespace-nowrap text-slate-50 sm:text-3xl sm:leading-9">
          {fmt(shown, digits)}
          {unit && <span className="ml-1 text-base font-medium text-slate-400">{unit}</span>}
        </p>
      )}
      <div className="mt-auto flex items-end justify-between gap-3 pt-3">
        <div className="min-w-0 text-sm">
          <p className={`flex items-center gap-1 font-medium tabular-nums ${tone}`}>
            <TrendIcon
              key={flat ? 'flat' : change > 0 ? 'up' : 'down'}
              size={15}
              aria-hidden
              className="shrink-0 animate-nudge"
              style={{ '--nudge': change > 0 ? '6px' : '-6px' } as React.CSSProperties}
            />
            <span>{changeText}</span>
          </p>
          <p className="text-slate-400">{note}</p>
        </div>
        <div className="hidden w-22 shrink-0 @min-[13.5rem]:block"><Sparkline values={trend} color={color} /></div>
      </div>
    </article>
  )
}

const output = (p: HistoryPoint) => SOURCE_IDS.reduce((sum, id) => sum + p[id], 0)

export function KpiCards({ sim, loading }: { sim: SimState; loading: boolean }) {
  const { snapshot, history } = sim
  const hourAgo = history.findLast((p) => p.t <= sim.t - 3_600_000) ?? history[0]!
  const recent = history.slice(-24)
  const outputChange = snapshot.generation - output(hourAgo)
  const nodeChange = snapshot.activeNodes - hourAgo.nodes
  const carbonChange = sim.carbon - hourAgo.carbon
  const efficiencyChange = snapshot.efficiency - hourAgo.efficiency

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <KpiCard
        icon={Zap} label="Energy output" value={snapshot.generation} digits={1} unit="GW" color="#34d399"
        change={outputChange} changeText={`${signed(outputChange, 1)} GW`} judged={false} note="in the last hour"
        trend={recent.map(output)} loading={loading}
      />
      <KpiCard
        icon={CircuitBoard} label="Smart nodes online" value={snapshot.activeNodes} digits={0} color="#22d3ee"
        change={nodeChange} changeText={signed(nodeChange)} note={`of ${fmt(TOTAL_NODES)} installed`}
        trend={recent.map((p) => p.nodes)} loading={loading}
      />
      <KpiCard
        icon={Leaf} label="CO₂ avoided" value={sim.carbon / 1e6} digits={2} unit="Mt" color="#34d399"
        change={carbonChange} changeText={`${signed(carbonChange / 1000)} kt/h`}
        note={`since ${fmtShortDate(sim.startedAt)}`}
        trend={recent.map((p) => p.carbon)} loading={loading}
      />
      <KpiCard
        icon={Gauge} label="System efficiency" value={snapshot.efficiency} digits={1} unit="%" color="#a78bfa"
        change={efficiencyChange} changeText={`${signed(efficiencyChange, 1)} pts`} note="in the last hour"
        trend={recent.map((p) => p.efficiency)} loading={loading}
      />
    </div>
  )
}
