// The timeline ("Zeitplan") of a show, a release or a band's marketing: which dates it shows and
// where they sit. Pure, so it is unit-tested; Timeline.tsx draws it.
import { differenceInCalendarDays, format, getISOWeek, parseISO } from 'date-fns'
import { de, enGB } from 'date-fns/locale'
import { addDays } from '@/lib/followUps'
import {
  ADVANCING_DAYS,
  HOME_COUNTRY,
  PAPERS_DAYS
} from '../../../../main/api/schemas/open_items.schema'
import type { EventStep } from '../../../../main/api/schemas/event_step.schema'
import type { DealMemoDetailDto } from '../../../../main/api/schemas/deal_memo.schema'
import type { FollowUpDto } from '../../../../main/api/schemas/followUp.schema'
import type { MarketingActionDto } from '../../../../main/api/schemas/marketing.schema'
import type { ReleaseDto } from '../../../../main/api/schemas/release.schema'
import { getLanguage, t } from '../../../../main/i18n/translate'

export type TimelineItem = {
  key: string
  label: string
  /** The day it has to be done, or it happens */
  date: string
  /** With a start it is a bar from there to `date` */
  start?: string | null
  /** 'day': a fixed date such as the show itself, never overdue */
  state: 'open' | 'done' | 'day'
  /** Waiting for someone since `start`, without a day it is due; `date` is today */
  waiting?: boolean
  /** The page's tab where it is changed */
  tab?: string
}

export type TimelineState = 'open' | 'overdue' | 'done' | 'day'

export const timelineState = (item: TimelineItem, today: string): TimelineState =>
  item.state === 'open' && item.date < today ? 'overdue' : item.state

/** More rows than this start folded */
export const TIMELINE_ROWS = 8

const byDate = (a: TimelineItem, b: TimelineItem): number =>
  a.date.localeCompare(b.date) || a.key.localeCompare(b.key)

/** The rows to show at first: what is open comes before what is done, all in date order */
export function shownItems(items: TimelineItem[], limit = TIMELINE_ROWS): TimelineItem[] {
  const open = items.filter((item) => item.state !== 'done').sort(byDate)
  const done = items.filter((item) => item.state === 'done').sort(byDate)
  const picked = open.slice(0, limit)
  const room = limit - picked.length
  return [...picked, ...(room > 0 ? done.slice(-room) : [])].sort(byDate)
}

export type TimelineScale = {
  /** A day's place in percent of the width */
  at: (iso: string) => number
  ticks: Array<{ key: string; label: string; at: number }>
  /** null: today is long after the last date */
  today: number | null
}

const days = (from: string, to: string): number =>
  differenceInCalendarDays(parseISO(to), parseISO(from))

/** Calendar weeks for up to about ten weeks, months beyond that */
export function timelineScale(items: TimelineItem[], today: string): TimelineScale {
  const dates = items.flatMap((item) => (item.start ? [item.start, item.date] : [item.date]))
  let first = dates.reduce((a, b) => (b < a ? b : a))
  let last = dates.reduce((a, b) => (b > a ? b : a))
  const withToday = today <= addDays(last, 14)
  if (withToday) {
    if (today < first) first = today
    if (today > last) last = today
  }
  const span = Math.max(days(first, last), 14)
  const pad = Math.max(1, Math.round(span * 0.04))
  const from = addDays(first, -pad)
  const total = span + 2 * pad
  const at = (iso: string): number => (days(from, iso) / total) * 100

  const ticks: TimelineScale['ticks'] = []
  if (total <= 77) {
    for (let day = 0; day < total; day++) {
      const iso = addDays(from, day)
      const date = parseISO(iso)
      if (date.getDay() === 1)
        ticks.push({ key: iso, label: t('KW {{week}}', { week: getISOWeek(date) }), at: at(iso) })
    }
  } else {
    const start = parseISO(from)
    const step = Math.ceil(total / 30 / 9)
    for (let month = 1; ; month += step) {
      const date = new Date(start.getFullYear(), start.getMonth() + month, 1)
      const iso = format(date, 'yyyy-MM-dd')
      if (at(iso) >= 100) break
      const locale = getLanguage() === 'en' ? enGB : de
      ticks.push({ key: iso, label: format(date, 'MMM yy', { locale }), at: at(iso) })
    }
  }
  // A label starting at the very edge would run out of the picture
  return {
    at,
    ticks: ticks.filter((tick) => tick.at < 94),
    today: withToday ? at(today) : null
  }
}

export const followUpItems = (followUps: FollowUpDto[]): TimelineItem[] =>
  followUps.map((followUp) => ({
    key: `follow-up:${followUp.id}`,
    label: followUp.note,
    date: followUp.dueDate,
    state: 'open'
  }))

/** Measures with a date; cancelled ones are left out */
export const marketingItems = (actions: MarketingActionDto[], tab?: string): TimelineItem[] =>
  actions.flatMap((action): TimelineItem[] => {
    const date = action.endDate ?? action.startDate
    if (!date || action.status === 'cancelled') return []
    return [
      {
        key: `marketing:${action.id}`,
        label: action.title,
        date,
        start: action.startDate !== date ? action.startDate : null,
        state: action.status === 'done' ? 'done' : 'open',
        tab
      }
    ]
  })

/** A show's dates: what is due when, by the same rules as its open points (OpenItemsService) */
export function eventTimeline(input: {
  event: Pick<
    DealMemoDetailDto,
    | 'date'
    | 'status'
    | 'optionUntil'
    | 'contractSentAt'
    | 'contractReturnedAt'
    | 'deposits'
    | 'hotelId'
  >
  /** The club's country, '' for unknown */
  country: string
  hotelDays: number
  advancingDone: boolean
  /** Steps ticked as done outside the program */
  ticked: ReadonlySet<EventStep>
  /** The papers of the show's tour are all done */
  tourPapersDone: boolean
  /** The fee is still to be billed (only known once the show is over) */
  invoiceOpen: boolean
  today: string
}): TimelineItem[] {
  const { event, ticked, today } = input
  if (event.status === 'cancelled') return []
  const items: TimelineItem[] = [
    { key: 'show', label: t('Show'), date: event.date, state: 'day', tab: 'itinerary' }
  ]
  const over = event.date < today
  const due = (key: string, label: string, date: string, done: boolean, tab: string) =>
    items.push({ key, label, date, state: done ? 'done' : 'open', tab })

  if (event.status === 'pending' && event.optionUntil)
    due('option', t('Option bis'), event.optionUntil, false, 'overview')
  if (event.contractSentAt) {
    const returned = event.contractReturnedAt
    const done = returned !== null || ticked.has('contract')
    // Sent and not back: the bar grows until today
    const until = returned ?? (done || today < event.contractSentAt ? event.contractSentAt : today)
    items.push({
      key: 'contract',
      label: done ? t('Vertrag unterschrieben') : t('Vertrag beim Veranstalter'),
      date: until,
      start: event.contractSentAt < until ? event.contractSentAt : null,
      state: done ? 'done' : 'open',
      waiting: !done,
      tab: 'financials'
    })
  }
  event.deposits.forEach((deposit, index) => {
    if (!deposit.dueDate) return
    const label =
      event.deposits.length > 1
        ? t('{{position}}. Vorkasse', { position: index + 1 })
        : t('Vorkasse')
    const done = Boolean(deposit.paidAt) || ticked.has('deposit')
    due(`deposit:${index}`, label, deposit.dueDate, done, 'financials')
  })
  if (event.status === 'confirmed') {
    // What the show itself needs is no longer to do once it is over
    const before = (key: string, label: string, lead: number, done: boolean, tab: string) => {
      if (done || !over) due(key, label, addDays(event.date, -lead), done, tab)
    }
    if (input.country && input.country !== HOME_COUNTRY)
      before(
        'papers',
        t('Papiere fürs Ausland'),
        PAPERS_DAYS,
        input.tourPapersDone || ticked.has('papers'),
        'advancing'
      )
    before(
      'hotel',
      t('Hotel buchen'),
      input.hotelDays,
      event.hotelId !== null || ticked.has('hotel'),
      'itinerary'
    )
    before(
      'advancing',
      t('Advancing fertig'),
      ADVANCING_DAYS,
      input.advancingDone || ticked.has('advancing'),
      'advancing'
    )
    due(
      'invoice',
      t('Rechnung stellen'),
      addDays(event.date, 1),
      ticked.has('invoice') || (over && !input.invoiceOpen),
      'financials'
    )
  }
  return items
}

/** A release's dates; the day itself and the pre-orders are fixed dates */
export const releaseTimeline = (
  release: Pick<
    ReleaseDto,
    'releaseDate' | 'preorderD2cDate' | 'preorderRetailDate' | 'preorderDigitalDate'
  >
): TimelineItem[] =>
  (
    [
      ['d2c', t('Pre-Order D2C'), release.preorderD2cDate],
      ['retail', t('Pre-Order Handel'), release.preorderRetailDate],
      ['digital', t('Pre-Order digital'), release.preorderDigitalDate],
      ['release', t('VÖ'), release.releaseDate]
    ] as const
  ).flatMap(([key, label, date]): TimelineItem[] =>
    date ? [{ key, label, date, state: 'day' }] : []
  )
