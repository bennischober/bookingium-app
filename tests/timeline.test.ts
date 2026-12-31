// The timeline of shows, releases and marketing, and the calendar's deadlines
import 'reflect-metadata'
import { beforeEach, describe, expect, it } from 'vitest'
import { container } from 'tsyringe'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { CalendarPlanService } from '../src/main/services/CalendarPlanService'
import { localIsoDate } from '../src/main/services/OpenItemsService'
import { addDays } from '../src/renderer/src/lib/followUps'
import {
  eventTimeline,
  marketingItems,
  releaseTimeline,
  shownItems,
  timelineScale,
  timelineState,
  type TimelineItem
} from '../src/renderer/src/components/timeline/timelineItems'
import { setupTestDb } from './helpers/setup'

setupTestDb()

const event = {
  date: '2027-06-30',
  status: 'confirmed' as const,
  optionUntil: null,
  contractSentAt: null,
  contractReturnedAt: null,
  deposits: [],
  hotelId: null
}
const show = (over: Partial<Parameters<typeof eventTimeline>[0]> = {}) =>
  eventTimeline({
    event,
    country: 'DE',
    hotelDays: 30,
    advancingDone: false,
    ticked: new Set(),
    tourPapersDone: false,
    invoiceOpen: false,
    today: '2027-06-01',
    ...over
  })
const dates = (items: TimelineItem[]) =>
  Object.fromEntries(items.map((item) => [item.key, `${item.date} ${item.state}`]))

describe('event timeline', () => {
  it('puts what is due before the show on its day', () => {
    expect(dates(show())).toEqual({
      show: '2027-06-30 day',
      hotel: '2027-05-31 open',
      advancing: '2027-06-09 open',
      invoice: '2027-07-01 open'
    })
    expect(timelineState(show().find((i) => i.key === 'hotel')!, '2027-06-01')).toBe('overdue')
  })

  it('asks for papers abroad only, until the tour has them', () => {
    expect(dates(show({ country: 'AT' })).papers).toBe('2027-05-19 open')
    expect(dates(show({ country: 'AT', tourPapersDone: true })).papers).toBe('2027-05-19 done')
  })

  it('drops what a past show no longer needs, and keeps the invoice until it is billed', () => {
    const past = { today: '2027-07-10' }
    expect(dates(show({ ...past, invoiceOpen: true }))).toEqual({
      show: '2027-06-30 day',
      invoice: '2027-07-01 open'
    })
    expect(dates(show(past)).invoice).toBe('2027-07-01 done')
  })

  it('draws a contract that is out until today', () => {
    const items = show({ event: { ...event, contractSentAt: '2027-05-20' } })
    expect(items.find((item) => item.key === 'contract')).toMatchObject({
      start: '2027-05-20',
      date: '2027-06-01',
      state: 'open'
    })
  })

  it('has nothing for a cancelled show, and only the option for a held one', () => {
    expect(show({ event: { ...event, status: 'cancelled' } })).toEqual([])
    const held = show({ event: { ...event, status: 'pending', optionUntil: '2027-06-05' } })
    expect(Object.keys(dates(held))).toEqual(['show', 'option'])
  })
})

describe('time line', () => {
  const item = (key: string, date: string, state: TimelineItem['state'] = 'open') => ({
    key,
    label: key,
    date,
    state
  })

  it('folds what is done before what is open', () => {
    const items = [
      item('a', '2027-01-01', 'done'),
      item('b', '2027-01-02', 'done'),
      item('c', '2027-01-03'),
      item('d', '2027-01-04')
    ]
    expect(shownItems(items, 3).map((i) => i.key)).toEqual(['b', 'c', 'd'])
  })

  it('shows calendar weeks for a short span, months for a long one, all inside the picture', () => {
    const short = timelineScale([item('a', '2027-01-04'), item('b', '2027-01-20')], '2027-01-10')
    expect(short.ticks.map((tick) => tick.label)).toContain('KW 1')
    const long = timelineScale([item('a', '2027-01-04'), item('b', '2028-06-20')], '2027-01-10')
    expect(long.ticks.length).toBeLessThanOrEqual(10)
    expect(long.ticks[0].label).not.toContain('KW')
    for (const scale of [short, long])
      for (const at of [scale.at('2027-01-04'), scale.today!, ...scale.ticks.map((i) => i.at)])
        expect(at >= 0 && at <= 100).toBe(true)
    // Long over: today would squeeze the dates together
    expect(timelineScale([item('a', '2026-01-04')], '2027-01-10').today).toBeNull()
  })

  it('takes only what has a date', () => {
    const release = { preorderD2cDate: null, preorderRetailDate: null, preorderDigitalDate: null }
    expect(releaseTimeline({ ...release, releaseDate: null })).toEqual([])
    expect(releaseTimeline({ ...release, releaseDate: '2027-02-05' })).toHaveLength(1)
    const measure = { id: 1, title: 'Radio', status: 'booked', startDate: null, endDate: null }
    expect(marketingItems([measure] as never)).toEqual([])
    expect(marketingItems([{ ...measure, startDate: '2027-02-01' }] as never)).toHaveLength(1)
  })
})

describe('calendar plan', () => {
  const today = localIsoDate()
  let bandId: number

  beforeEach(() => {
    const company = db
      .insert(schema.company)
      .values({ name: 'Testfirma' })
      .returning({ id: schema.company.id })
      .get()
    bandId = db
      .insert(schema.band)
      .values({ name: 'Testband', company_id: company.id })
      .returning({ id: schema.band.id })
      .get().id
  })
  const addShow = (values: Partial<typeof schema.deal_memo.$inferInsert>) =>
    db
      .insert(schema.deal_memo)
      .values({ name: 'Show', band_id: bandId, date: addDays(today, 31), ...values })
      .returning({ id: schema.deal_memo.id })
      .get().id
  const plan = () =>
    container
      .resolve(CalendarPlanService)
      .between(today, addDays(today, 20))
      .map((entry) => [entry.date, entry.title])

  it('shows deadlines, releases and measures on their day', () => {
    const id = addShow({ status: 'confirmed', tour: 'Herbst' })
    addShow({ status: 'pending', option_until: addDays(today, 5) })
    addShow({ status: 'cancelled' })
    db.insert(schema.deal_memo_deposit)
      .values({ deal_memo_id: id, position: 1, amount_cents: 100, due_date: addDays(today, 7) })
      .run()
    db.insert(schema.release)
      .values({ title: 'Album', band_id: bandId, release_date: addDays(today, 8) })
      .run()
    db.insert(schema.marketing_action)
      .values([
        {
          band_id: bandId,
          kind: 'other',
          title: 'Plakate',
          start_date: addDays(today, 9),
          end_date: addDays(today, 12)
        },
        {
          band_id: bandId,
          kind: 'other',
          title: 'Storno',
          status: 'cancelled',
          start_date: addDays(today, 9)
        }
      ])
      .run()
    expect(plan()).toEqual([
      [addDays(today, 5), 'Option läuft ab'],
      [addDays(today, 7), 'Vorkasse fällig'],
      [addDays(today, 8), 'VÖ'],
      [addDays(today, 9), 'Start: Plakate'],
      [addDays(today, 10), 'Advancing fertig'],
      [addDays(today, 12), 'Ende: Plakate']
    ])

    // Ticked as done outside the program: no deadline any more
    db.insert(schema.event_step_done).values({ deal_memo_id: id, step: 'advancing' }).run()
    expect(plan().map(([, title]) => title)).not.toContain('Advancing fertig')
  })
})
