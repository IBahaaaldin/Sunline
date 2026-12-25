import type { ReactNode } from 'react'

export function PanelHeader({ title, children, note }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 className="type-wide text-lg font-semibold text-slate-50">{title}</h2>
        {note && <p className="mt-0.5 max-w-[80ch] text-pretty text-sm text-slate-400">{note}</p>}
      </div>
      {children}
    </header>
  )
}

interface SegmentedProps<T extends string | number> {
  label: string
  options: readonly { value: T; label: ReactNode; title?: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}

export function Segmented<T extends string | number>({
  label, options, value, onChange, className = '',
}: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-lg bg-slate-950 p-1 ${className}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onChange(option.value)}
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-slate-400 transition-colors hover:text-slate-100 aria-pressed:bg-slate-800 aria-pressed:text-slate-50 md:h-8"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-shimmer rounded-md bg-slate-800 ${className}`} />
}

export const selectStyle =
  'h-11 min-w-0 rounded-lg border border-line bg-slate-950 select-chevron pl-3 pr-9 text-sm text-slate-200 hover:border-slate-600 md:h-10'
