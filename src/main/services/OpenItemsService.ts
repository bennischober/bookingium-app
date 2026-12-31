import { injectable, inject } from 'tsyringe'
import { and, asc, eq, gte, isNotNull, isNull, lt, lte, ne, not, sql, type SQL } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'
import { notArchived } from '../repositories/archiveFilter'
import { fromCents } from '../einvoice/amounts'
import { SettingsService } from './SettingsService'
import {
  ADVANCING_DAYS,
  HOME_COUNTRY,
  PAPERS_DAYS,
  type OpenItemDto
} from '../api/schemas/open_items.schema'

/** The local calendar day as 2026-10-21 */
export function localIsoDate(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  return localIsoDate(new Date(year, month - 1, day + days))
}

type EventRow = { eventId: number; eventName: string; eventDate: string; bandName: string | null }

const ORDER: Record<OpenItemDto['kind'], number> = {
  contract: 0,
  deposit: 1,
  invoice: 2,
  hotel: 3,
  advancing: 4,
  tickets: 5,
  papers: 6,
  option: 7
}

/** An option shows as an open point this many days before it runs out */
export const OPTION_WARN_DAYS = 3

/** #235: a quota's sales report is old after this many days */
export const TICKET_REPORT_DAYS = 14

/**
 * The show's fee is billed by invoices in one of `statuses` (literals, not input). The management
 * fee to the band does not count, nor does an invoice over one of the event's deposits, unless the
 * invoices together reach the guarantee.
 */
function showBilled(statuses: string): SQL {
  const invoices = `from "invoice" "i" where "i"."deal_memo_id" = "deal_memo"."id"
    and "i"."kind" = 'invoice' and "i"."status" in (${statuses})
    and not exists (select 1 from "event_settlement" "s" where "s"."fee_invoice_id" = "i"."id")`
  return sql.raw(`(exists (select 1 ${invoices}
      and not exists (select 1 from "deal_memo_deposit" "d"
        where "d"."deal_memo_id" = "deal_memo"."id" and "d"."amount_cents" > 0
          and ("d"."invoice_id" = "i"."id" or ("d"."invoice_id" is null
            and "d"."amount_cents" in ("i"."subtotal_net_cents", "i"."total_gross_cents")))))
    or (coalesce("deal_memo"."guarantee_cents", 0) > 0 and "deal_memo"."guarantee_cents" <=
      (select coalesce(sum("i"."subtotal_net_cents"), 0) ${invoices})))`)
}

/**
 * #201: the "Offene Punkte" of the dashboard and of each event page, computed from the data
 * the app already holds. A cancelled and an archived event have no open points. Once the show's
 * fee is paid (showBilled), contract, deposits, invoice and option are settled; what the show
 * itself needs (hotel, advancing, tickets, papers) stays open until it is over.
 *
 * - contract: sent, but not back signed
 * - deposit: unpaid and due (a deposit without a due date is due once the contract is back)
 * - invoice: a confirmed show is over and its fee is not billed (showBilled)
 * - hotel: a confirmed show within the next `openItemsHotelDays` days has no hotel
 * - papers: a confirmed show abroad within PAPERS_DAYS; none when its tour lists papers and all
 *   of them are done (tour_paper), so a tour abroad is ticked once, not show by show
 *
 * Follow-ups (Wiedervorlagen) are open points too; the renderer takes them from followUp.listOpen.
 * A step ticked as done outside the program (event_step_done, "extern erledigt") is no open
 * point: all points of that kind of the event are gone.
 */
@injectable()
export class OpenItemsService {
  constructor(@inject(SettingsService) private settings: SettingsService) {}

  /**
   * What is still to do for a show, on the day it is due (the calendar): advancing
   * ADVANCING_DAYS before the show, unpaid deposits, and options running out
   */
  deadlinesBetween(from: string, to: string, today: string = localIsoDate()) {
    const memo = schema.deal_memo
    const deposit = schema.deal_memo_deposit
    const working = and(notArchived(), isNull(memo.production_id))
    const notTicked = (step: 'advancing' | 'deposit') =>
      sql`not exists (select 1 from ${schema.event_step_done} where ${schema.event_step_done.deal_memo_id} = ${memo.id} and ${schema.event_step_done.step} = ${step})`
    const base = {
      eventId: memo.id,
      eventName: memo.name,
      bandId: memo.band_id,
      tour: memo.tour
    }
    const advancing = db
      .select({ ...base, eventDate: memo.date })
      .from(memo)
      .leftJoin(schema.event_advancing, eq(schema.event_advancing.deal_memo_id, memo.id))
      .where(
        and(
          working,
          eq(memo.status, 'confirmed'),
          gte(memo.date, today),
          gte(memo.date, addDays(from, ADVANCING_DAYS)),
          lte(memo.date, addDays(to, ADVANCING_DAYS)),
          sql`coalesce(${schema.event_advancing.status}, 'open') <> 'done'`,
          notTicked('advancing')
        )
      )
      .all()
    const deposits = db
      .select({ ...base, id: deposit.id, date: sql<string>`${deposit.due_date}` })
      .from(deposit)
      .innerJoin(memo, eq(deposit.deal_memo_id, memo.id))
      .where(
        and(
          working,
          ne(memo.status, 'cancelled'),
          isNull(deposit.paid_at),
          gte(deposit.due_date, from),
          lte(deposit.due_date, to),
          not(showBilled("'paid'")),
          notTicked('deposit')
        )
      )
      .all()
    const options = db
      .select({ ...base, date: sql<string>`${memo.option_until}` })
      .from(memo)
      .where(
        and(
          working,
          eq(memo.status, 'pending'),
          gte(memo.option_until, from),
          lte(memo.option_until, to)
        )
      )
      .all()
    return [
      ...advancing.map(({ eventDate, ...row }) => ({
        ...row,
        kind: 'advancing' as const,
        id: row.eventId,
        date: addDays(eventDate, -ADVANCING_DAYS)
      })),
      ...deposits.map((row) => ({ ...row, kind: 'deposit' as const })),
      ...options.map((row) => ({ ...row, kind: 'option' as const, id: row.eventId }))
    ]
  }

  async list(eventId?: number, today: string = localIsoDate()): Promise<OpenItemDto[]> {
    const memo = schema.deal_memo
    const invoice = schema.invoice
    const hotelHorizon = addDays(today, this.settings.get().openItemsHotelDays)

    const working = and(
      notArchived(),
      ne(memo.status, 'cancelled'),
      // An act of an own event has the promoter's checklist on the event page instead
      isNull(memo.production_id),
      eventId === undefined ? undefined : eq(memo.id, eventId)
    )
    const unpaid = and(working, not(showBilled("'paid'")))
    const base = {
      eventId: memo.id,
      eventName: memo.name,
      eventDate: memo.date,
      bandName: schema.band.name
    }

    const advancingHorizon = addDays(today, ADVANCING_DAYS)
    const reportCutoff = addDays(today, -TICKET_REPORT_DAYS)
    const lastReport = sql<
      string | null
    >`(select max(${schema.ticket_report.report_date}) from ${schema.ticket_report} where ${schema.ticket_report.deal_memo_id} = ${memo.id})`

    const tourPapers = (done: 'all' | 'open') =>
      sql`exists (select 1 from ${schema.tour_paper} where ${schema.tour_paper.tour} = ${memo.tour}${
        done === 'open' ? sql` and ${schema.tour_paper.done_at} is null` : sql``
      })`
    const papersHorizon = addDays(today, PAPERS_DAYS)

    const [contracts, deposits, shows, hotels, advancing, tickets, options, papers] =
      await Promise.all([
        db
          .select({ ...base, date: memo.contract_sent_at })
          .from(memo)
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .where(and(unpaid, isNotNull(memo.contract_sent_at), isNull(memo.contract_returned_at))),
        db
          .select({
            ...base,
            date: sql<string>`coalesce(${schema.deal_memo_deposit.due_date}, ${memo.contract_returned_at})`,
            position: schema.deal_memo_deposit.position,
            amountCents: schema.deal_memo_deposit.amount_cents
          })
          .from(schema.deal_memo_deposit)
          .innerJoin(memo, eq(schema.deal_memo_deposit.deal_memo_id, memo.id))
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .where(
            and(
              unpaid,
              isNull(schema.deal_memo_deposit.paid_at),
              sql`coalesce(${schema.deal_memo_deposit.due_date}, ${memo.contract_returned_at}) <= ${today}`
            )
          )
          .orderBy(asc(schema.deal_memo_deposit.position)),
        db
          .select({
            ...base,
            drafts: sql<number>`(select count(*) from ${invoice} where ${invoice.deal_memo_id} = ${memo.id}
            and ${invoice.kind} = 'invoice' and ${invoice.status} = 'draft'
            and not exists (select 1 from "event_settlement" "s" where "s"."fee_invoice_id" = ${invoice.id}))`
          })
          .from(memo)
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .where(
            and(
              working,
              eq(memo.status, 'confirmed'),
              lt(memo.date, today),
              not(showBilled("'issued', 'overdue', 'paid'"))
            )
          ),
        db
          .select(base)
          .from(memo)
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .where(
            and(
              working,
              eq(memo.status, 'confirmed'),
              isNull(memo.hotel_id),
              gte(memo.date, today),
              lte(memo.date, hotelHorizon)
            )
          ),
        db
          .select({
            ...base,
            status: schema.event_advancing.status,
            since: schema.event_advancing.status_date
          })
          .from(memo)
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .leftJoin(schema.event_advancing, eq(schema.event_advancing.deal_memo_id, memo.id))
          .where(
            and(
              working,
              eq(memo.status, 'confirmed'),
              gte(memo.date, today),
              lte(memo.date, advancingHorizon),
              sql`coalesce(${schema.event_advancing.status}, 'open') <> 'done'`
            )
          ),
        db
          .select({ ...base, lastReport })
          .from(memo)
          .innerJoin(schema.event_ticket_quota, eq(schema.event_ticket_quota.deal_memo_id, memo.id))
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .where(
            and(
              working,
              ne(memo.status, 'cancelled'),
              gte(memo.date, today),
              isNotNull(schema.event_ticket_quota.quota),
              sql`coalesce(${lastReport}, '') < ${reportCutoff}`
            )
          ),
        db
          .select({ ...base, until: memo.option_until, rank: memo.option_rank })
          .from(memo)
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .where(
            and(
              unpaid,
              eq(memo.status, 'pending'),
              isNotNull(memo.option_until),
              lte(memo.option_until, addDays(today, OPTION_WARN_DAYS))
            )
          ),
        db
          .select(base)
          .from(memo)
          .leftJoin(schema.band, eq(memo.band_id, schema.band.id))
          .innerJoin(schema.venue, eq(memo.venue_id, schema.venue.id))
          .innerJoin(schema.address, eq(schema.venue.address_id, schema.address.id))
          .where(
            and(
              working,
              eq(memo.status, 'confirmed'),
              gte(memo.date, today),
              lte(memo.date, papersHorizon),
              ne(schema.address.country_code, ''),
              ne(schema.address.country_code, HOME_COUNTRY),
              sql`not (${memo.tour} <> '' and ${tourPapers('all')} and not ${tourPapers('open')})`
            )
          )
      ])

    const item = (
      kind: OpenItemDto['kind'],
      row: EventRow,
      date: string,
      extra: Partial<OpenItemDto> = {}
    ): OpenItemDto => ({
      kind,
      eventId: row.eventId,
      eventName: row.eventName,
      eventDate: row.eventDate,
      bandName: row.bandName,
      date,
      depositPosition: null,
      depositAmount: null,
      hasDraftInvoice: false,
      advancingStatus: null,
      advancingSince: null,
      lastReportAt: null,
      optionRank: null,
      ...extra
    })

    const items: OpenItemDto[] = [
      ...contracts.map((row) => item('contract', row, row.date ?? row.eventDate)),
      ...deposits.map((row) =>
        item('deposit', row, row.date, {
          depositPosition: row.position,
          depositAmount: fromCents(row.amountCents)
        })
      ),
      ...shows.map((row) =>
        item('invoice', row, row.eventDate, { hasDraftInvoice: Number(row.drafts) > 0 })
      ),
      ...hotels.map((row) => item('hotel', row, row.eventDate)),
      ...advancing.map((row) =>
        item('advancing', row, row.eventDate, {
          advancingStatus: row.status ?? 'open',
          advancingSince: row.since ?? null
        })
      ),
      ...tickets.map((row) =>
        item('tickets', row, row.lastReport ?? row.eventDate, { lastReportAt: row.lastReport })
      ),
      ...papers.map((row) => item('papers', row, row.eventDate)),
      ...options.map((row) =>
        item('option', row, row.until ?? row.eventDate, { optionRank: row.rank })
      )
    ]

    // Steps done outside the program are no open points
    const ticked = new Set(
      db
        .select({ eventId: schema.event_step_done.deal_memo_id, step: schema.event_step_done.step })
        .from(schema.event_step_done)
        .where(eventId === undefined ? undefined : eq(schema.event_step_done.deal_memo_id, eventId))
        .all()
        .map((row) => `${row.eventId}:${row.step}`)
    )

    // Oldest first: what has waited longest comes first; then by kind, then event
    return items
      .filter((open) => !ticked.has(`${open.eventId}:${open.kind}`))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || ORDER[a.kind] - ORDER[b.kind] || a.eventId - b.eventId
      )
  }
}
