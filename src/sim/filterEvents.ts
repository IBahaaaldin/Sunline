import { REGION_NAME } from './config'
import type { EventKind, GridEvent, RegionId, Severity } from './types'

export interface EventFilters {
  query: string
  kind: EventKind | 'all'
  severity: Severity | 'all'
  region: RegionId | 'all'
}

export const NO_FILTERS: EventFilters = { query: '', kind: 'all', severity: 'all', region: 'all' }
export const regionLabel = (region: GridEvent['region']) => (region === 'global' ? 'All regions' : REGION_NAME[region])

// Fold accents, so "sao paulo" finds "São Paulo".
const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Every word must appear somewhere in the row. A blank query matches everything. */
export function filterEvents(events: readonly GridEvent[], filters: EventFilters): GridEvent[] {
  const words = fold(filters.query).split(/\s+/).filter(Boolean)
  return events.filter((e) => {
    if (filters.kind !== 'all' && e.kind !== filters.kind) return false
    if (filters.severity !== 'all' && e.severity !== filters.severity) return false
    if (filters.region !== 'all' && e.region !== filters.region) return false
    if (words.length === 0) return true
    const text = fold(`${e.title} ${e.detail} ${regionLabel(e.region)} ${e.kind} ${e.severity}`)
    return words.every((w) => text.includes(w))
  })
}
