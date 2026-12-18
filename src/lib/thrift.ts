import type { IsoDate, ThriftPlan } from '@/types'
import { formatDate } from './dates'
import { addDays, addMonths } from './loans'

/**
 * Seasonal thrift: the contribution dates of a season, from its start, every week or month,
 * before the collection date. Mirrors services/thrift.py on the server.
 */
export function seasonDates(
  p: Pick<ThriftPlan, 'frequency' | 'seasonStart' | 'collectionDate'>,
): IsoDate[] {
  return scheduleDates(p.seasonStart, p.collectionDate, p.frequency)
}

/** Payment dates from `start`, every week or month, before `end`. Also used by target plans. */
export function scheduleDates(
  start: IsoDate | null,
  end: IsoDate | null,
  frequency: 'daily' | 'weekly' | 'monthly',
): IsoDate[] {
  if (!start || !end) return []
  const out: IsoDate[] = []
  for (let i = 0; i <= 400; i++) {
    const d = frequency === 'monthly' ? addMonths(start, i) : addDays(start, 7 * i)
    if (d >= end) break
    out.push(d)
  }
  return out
}

export const seasonLength = (
  p: Pick<ThriftPlan, 'frequency' | 'seasonStart' | 'collectionDate'>,
): number => seasonDates(p).length

export const SEASON_STATUS_LABELS = {
  on_track: 'On track',
  behind: 'Behind',
  paid_up: 'Paid up',
  collected: 'Collected',
} as const

export const SEASON_STATUS_TONES = {
  on_track: 'info',
  behind: 'warning',
  paid_up: 'success',
  collected: 'neutral',
} as const

const EVERY = { daily: 'every working day', weekly: 'every week', monthly: 'every month' } as const
const PERIODS = { daily: 'days', weekly: 'weeks', monthly: 'months' } as const

/** "every month for 12 months, collected from 15 Dec 2027" */
export function planSchedule(
  p: Pick<ThriftPlan, 'frequency' | 'cycleLength' | 'kind' | 'collectionDate'>,
): string {
  const base = `${EVERY[p.frequency]} for ${p.cycleLength} ${PERIODS[p.frequency]}`
  return p.kind === 'seasonal' && p.collectionDate
    ? `${base}, collected from ${formatDate(p.collectionDate)}`
    : base
}

/** "12 months" */
export const planLength = (p: Pick<ThriftPlan, 'frequency' | 'cycleLength'>): string =>
  `${p.cycleLength} ${PERIODS[p.frequency]}`
