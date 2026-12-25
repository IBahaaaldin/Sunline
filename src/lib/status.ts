import type { GridStatus, RegionStatus } from '../sim/types'

export const GRID_STATUS: Record<GridStatus, { label: string; text: string; dot: string; hex: string }> = {
  stable: { label: 'Stable', text: 'text-emerald-300', dot: 'bg-emerald-400', hex: '#34d399' },
  strained: { label: 'Strained', text: 'text-amber-300', dot: 'bg-amber-400', hex: '#fbbf24' },
  critical: { label: 'Critical', text: 'text-rose-300', dot: 'bg-rose-400', hex: '#fb7185' },
}

export const REGION_STATUS: Record<RegionStatus, { label: string; text: string; hex: string }> = {
  balanced: { label: 'Balanced', text: 'text-emerald-300', hex: '#34d399' },
  surplus: { label: 'Too much', text: 'text-amber-300', hex: '#fbbf24' },
  short: { label: 'Too little', text: 'text-amber-300', hex: '#fbbf24' },
  outage: { label: 'Outage', text: 'text-rose-300', hex: '#fb7185' },
}
