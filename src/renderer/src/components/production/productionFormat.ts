import { formatShortDate } from '@/lib/utils'
import { uiLocale } from '../../../../main/i18n/translate'

// Shared by the own events' pages: the tabs in the URL and how days are written

export const PRODUCTION_TABS = [
  'overview',
  'timetable',
  'acts',
  'passes',
  'shifts',
  'tickets',
  'tasks',
  'budget'
] as const
export type ProductionTab = (typeof PRODUCTION_TABS)[number]
export const isProductionTab = (value: unknown): value is ProductionTab =>
  PRODUCTION_TABS.includes(value as ProductionTab)

/** "Fr., 16.07." */
export const dayName = (date: string): string =>
  new Date(`${date}T00:00:00`).toLocaleDateString(uiLocale(), {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit'
  })

/** One day, or first – last day */
export const dateRange = (start: string, end: string): string =>
  start === end ? formatShortDate(start) : `${formatShortDate(start)} – ${formatShortDate(end)}`
