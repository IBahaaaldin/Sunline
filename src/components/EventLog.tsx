import { useDeferredValue, useMemo, useState } from 'react'
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Info, OctagonAlert, Search, SearchX, TriangleAlert, X,
  type LucideIcon,
} from 'lucide-react'
import { usePulse } from '../hooks/usePulse'
import { fmt, fmtPower, fmtShortDate, fmtTime } from '../lib/format'
import { REGIONS } from '../sim/config'
import { filterEvents, NO_FILTERS, regionLabel, type EventFilters } from '../sim/filterEvents'
import type { EventKind, GridEvent, Severity } from '../sim/types'
import { PanelHeader, Segmented, Skeleton, selectStyle } from './ui'

const PAGE_SIZE = 10

const SEVERITY: Record<Severity, { label: string; icon: LucideIcon; style: string }> = {
  critical: { label: 'Critical', icon: OctagonAlert, style: 'bg-rose-400/12 text-rose-300' },
  warning: { label: 'Warning', icon: TriangleAlert, style: 'bg-amber-400/12 text-amber-300' },
  info: { label: 'Info', icon: Info, style: 'bg-cyan-400/10 text-cyan-300' },
}
const KIND: Record<EventKind, { label: string; plural: string; dot: string }> = {
  alert: { label: 'Alert', plural: 'Alerts', dot: 'bg-amber-400' },
  adjustment: { label: 'Adjustment', plural: 'Adjustments', dot: 'bg-emerald-400' },
  optimization: { label: 'Optimization', plural: 'Optimizations', dot: 'bg-violet-400' },
}

function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, icon: Icon, style } = SEVERITY[severity]
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-semibold ${style}`}>
      <Icon size={13} aria-hidden /> {label}
    </span>
  )
}

function KindLabel({ kind }: { kind: EventKind }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className={`size-2 rounded-full ${KIND[kind].dot}`} /> {KIND[kind].label}
    </span>
  )
}

type SortKey = 't' | 'impact'
interface Sort {
  key: SortKey
  descending: boolean
}

function SortButton({ label, column, sort, onSort }: { label: string; column: SortKey; sort: Sort; onSort: (key: SortKey) => void }) {
  const Icon = sort.key !== column ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp
  return (
    <button type="button" onClick={() => onSort(column)} className="inline-flex items-center gap-1.5 rounded py-1 font-medium hover:text-slate-50">
      {label} <Icon size={14} aria-hidden className={sort.key === column ? 'text-slate-100' : 'text-slate-500'} />
    </button>
  )
}

interface EventLogProps {
  events: GridEvent[]
  /** Current grid time, epoch milliseconds. */
  now: number
  running: boolean
  loading: boolean
  filters: EventFilters
  onFilters: (filters: EventFilters) => void
}

export function EventLog({ events, now, running, loading, filters, onFilters }: EventLogProps) {
  const [sort, setSort] = useState<Sort>({ key: 't', descending: true })
  const [page, setPage] = useState(0)
  const [filtering, startFiltering] = usePulse(220)
  const applied = useDeferredValue(filters)

  const counts = useMemo(() => {
    const base = filterEvents(events, { ...applied, kind: 'all' })
    const count = (kind: EventKind) => base.filter((e) => e.kind === kind).length
    return { all: base.length, alert: count('alert'), adjustment: count('adjustment'), optimization: count('optimization') }
  }, [events, applied])

  const matches = useMemo(() => {
    const direction = sort.descending ? -1 : 1
    return filterEvents(events, applied).sort((a, b) => {
      const difference = sort.key === 't' ? a.t - b.t : (a.impact ?? -1) - (b.impact ?? -1)
      return difference * direction || b.id - a.id
    })
  }, [events, applied, sort])

  const update = (change: Partial<EventFilters>) => {
    onFilters({ ...filters, ...change })
    setPage(0)
    startFiltering()
  }
  const clear = () => update(NO_FILTERS)
  const onSort = (key: SortKey) => {
    setSort((s) => ({ key, descending: s.key === key ? !s.descending : true }))
    setPage(0)
  }

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const latest = events[0]
  const busy = loading || filtering
  const newest = running && latest && now - latest.t < 1_800_000 ? latest.id : undefined
  const filtered = filters.query.trim() !== '' || filters.kind !== 'all' || filters.severity !== 'all' || filters.region !== 'all'
  const ariaSort = (key: SortKey) => (sort.key !== key ? 'none' : sort.descending ? 'descending' : 'ascending')

  return (
    <div className="panel @container p-4 sm:p-5">
      <PanelHeader title="Event log" note="Faults, automatic adjustments and optimizations as they happen." />

      <div className="mt-4 flex flex-wrap gap-2">
        <div className="relative basis-full @3xl:flex-1 @3xl:basis-0">
          <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            role="searchbox"
            aria-label="Search events"
            placeholder="Search by city, event or region"
            maxLength={80}
            value={filters.query}
            onChange={(e) => update({ query: e.currentTarget.value })}
            className="h-11 w-full rounded-lg border border-line bg-slate-950 pr-11 pl-9 text-base text-slate-100 placeholder:text-slate-400 hover:border-slate-600 md:h-10 md:text-sm"
          />
          {filters.query && (
            <button type="button" aria-label="Clear search" onClick={() => update({ query: '' })}
              className="absolute top-0 right-0 grid h-full w-11 place-items-center text-slate-400 hover:text-slate-100">
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
        <select aria-label="Severity" className={`flex-1 @3xl:flex-none ${selectStyle}`} value={filters.severity}
          onChange={(e) => update({ severity: e.currentTarget.value as EventFilters['severity'] })}>
          <option value="all">Any severity</option>
          {Object.entries(SEVERITY).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}
        </select>
        <select aria-label="Region" className={`flex-1 @3xl:flex-none ${selectStyle}`} value={filters.region}
          onChange={(e) => update({ region: e.currentTarget.value as EventFilters['region'] })}>
          <option value="all">Every region</option>
          {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>

      <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Segmented
          label="Event type"
          value={filters.kind}
          onChange={(kind) => update({ kind })}
          options={(['all', 'alert', 'adjustment', 'optimization'] as const).map((kind) => ({
            value: kind,
            label: <>{kind === 'all' ? 'All' : KIND[kind].plural} <span className="text-slate-400 tabular-nums">{counts[kind]}</span></>,
          }))}
        />
      </div>

      {/* The height is held at a full page, so filtering never makes the layout jump. */}
      <div className="mt-4 @3xl:min-h-[37.5rem]" aria-busy={busy}>
        {!busy && visible.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 text-center @3xl:min-h-[37.5rem]">
            <SearchX size={32} aria-hidden className="text-slate-500" />
            <p className="font-medium text-slate-100">No matching grid events found</p>
            <p className="max-w-[45ch] text-sm break-words text-slate-400">
              {filters.query.trim()
                ? `Nothing matches “${filters.query.trim()}” with these filters. Try a city such as Lagos, or clear the filters.`
                : 'No events fit this combination of filters yet.'}
            </p>
            <button type="button" onClick={clear} className="mt-1 h-11 rounded-lg bg-slate-800 px-4 text-sm font-medium text-slate-100 hover:bg-slate-700">
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <table className="hidden w-full text-left text-sm @3xl:table">
              <thead className="border-b border-line text-slate-300">
                <tr>
                  <th scope="col" aria-sort={ariaSort('t')} className="w-32 py-2 pr-4 font-medium"><SortButton label="Time (UTC)" column="t" sort={sort} onSort={onSort} /></th>
                  <th scope="col" className="w-28 py-2 pr-4 font-medium">Severity</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Event</th>
                  <th scope="col" className="w-34 py-2 pr-4 font-medium">Type</th>
                  <th scope="col" className="w-34 py-2 pr-4 font-medium">Region</th>
                  <th scope="col" aria-sort={ariaSort('impact')} className="w-24 py-2 text-right font-medium"><SortButton label="Impact" column="impact" sort={sort} onSort={onSort} /></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {busy
                  ? Array.from({ length: PAGE_SIZE }, (_, i) => (
                      <tr key={i} className="h-14"><td colSpan={6}><Skeleton className="h-5" /></td></tr>
                    ))
                  : visible.map((e) => (
                      <tr key={e.id} className={`h-14 hover:bg-panel-raised ${e.id === newest ? 'animate-flash' : ''}`}>
                        <td className="pr-4 whitespace-nowrap text-slate-400 tabular-nums">
                          <span className="font-medium text-slate-200">{fmtTime(e.t)}</span> {fmtShortDate(e.t)}
                        </td>
                        <td className="pr-4"><SeverityBadge severity={e.severity} /></td>
                        <td className="py-2 pr-4 leading-snug">
                          <span className="block font-medium text-slate-100">{e.title}</span>
                          <span className="block text-slate-400">{e.detail}</span>
                        </td>
                        <td className="pr-4"><KindLabel kind={e.kind} /></td>
                        <td className="pr-4">{regionLabel(e.region)}</td>
                        <td className="text-right whitespace-nowrap text-slate-200 tabular-nums">{e.impact === null ? '–' : fmtPower(e.impact)}</td>
                      </tr>
                    ))}
              </tbody>
            </table>

            <ul className="divide-y divide-line border-y border-line @3xl:hidden">
              {busy
                ? Array.from({ length: PAGE_SIZE }, (_, i) => <li key={i} className="py-4"><Skeleton className="h-16" /></li>)
                : visible.map((e) => (
                    <li key={e.id} className={`py-3.5 text-sm ${e.id === newest ? 'animate-flash' : ''}`}>
                      <div className="flex items-center justify-between gap-3">
                        <SeverityBadge severity={e.severity} />
                        <span className="text-slate-400 tabular-nums">{fmtTime(e.t)}, {fmtShortDate(e.t)}</span>
                      </div>
                      <p className="mt-2 font-medium text-slate-100">{e.title}</p>
                      <p className="text-slate-400">{e.detail}</p>
                      <p className="mt-1.5 flex flex-wrap gap-x-4 text-slate-300">
                        <KindLabel kind={e.kind} /> <span>{regionLabel(e.region)}</span>
                        {e.impact !== null && <span className="tabular-nums">{fmtPower(e.impact)}</span>}
                      </p>
                    </li>
                  ))}
            </ul>
          </>
        )}
      </div>

      <footer className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-400">
        <p>
          {matches.length > 0
            ? `${fmt(current * PAGE_SIZE + 1)} to ${fmt(current * PAGE_SIZE + visible.length)} of ${fmt(matches.length)}`
            : 'No events'}
          {filtered && matches.length > 0 && (
            <button type="button" onClick={clear} className="ml-3 h-9 font-medium text-cyan-300 hover:text-cyan-200">Clear filters</button>
          )}
        </p>
        <div className="flex gap-2">
          {([['Previous page', ChevronLeft, current - 1], ['Next page', ChevronRight, current + 1]] as const).map(([label, Icon, target]) => (
            <button key={label} type="button" aria-label={label} disabled={target < 0 || target >= pages} onClick={() => setPage(target)}
              className="grid size-11 place-items-center rounded-lg border border-line text-slate-200 hover:border-slate-600 disabled:text-slate-600 disabled:hover:border-line md:size-9">
              <Icon size={18} aria-hidden />
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
