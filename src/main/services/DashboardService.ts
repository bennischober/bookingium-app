import { injectable } from 'tsyringe'
import { and, count, eq, gte, inArray, lt, lte, ne, sql } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'
import { overdueInvoiceWhere } from '../repositories/invoice/queries'
import { invoicePaidCents } from '../repositories/BankStatementRepository'
import { fromCents } from '../einvoice/amounts'
import { notArchived } from '../repositories/archiveFilter'
import type { DashboardStatsDto } from '../api/routers/dashboard.router'
import { localIsoDate } from '../utils/localDate'

@injectable()
export class DashboardService {
  /**
   * Computes all dashboard statistics in SQL (single IPC round-trip, tiny
   * payload) instead of shipping 500 invoices + full directory tables to the
   * renderer and aggregating there.
   */
  async getStats(): Promise<DashboardStatsDto> {
    const today = new Date()
    // All bounds are local calendar days (toISOString would give the UTC day)
    const todayStr = localIsoDate(today)
    const in7Days = new Date(today)
    in7Days.setDate(in7Days.getDate() + 7)
    const in7DaysStr = localIsoDate(in7Days)
    const monthStartStr = todayStr.slice(0, 8) + '01'
    const nextMonthStartStr = localIsoDate(new Date(today.getFullYear(), today.getMonth() + 1, 1))

    const [upcoming, pending, thisMonth, openInvoices, overdue, bands, venues, companies, persons] =
      await Promise.all([
        db
          .select({
            id: schema.deal_memo.id,
            name: schema.deal_memo.name,
            date: schema.deal_memo.date,
            status: schema.deal_memo.status,
            bandName: schema.band.name,
            venueName: schema.venue.name
          })
          .from(schema.deal_memo)
          .leftJoin(schema.band, eq(schema.deal_memo.band_id, schema.band.id))
          .leftJoin(schema.venue, eq(schema.deal_memo.venue_id, schema.venue.id))
          .where(
            and(
              // D3: an archived gig is out of the working view
              notArchived(),
              gte(schema.deal_memo.date, todayStr),
              lte(schema.deal_memo.date, in7DaysStr),
              ne(schema.deal_memo.status, 'cancelled')
            )
          )
          .orderBy(schema.deal_memo.date)
          .limit(6),
        db
          .select({ n: count() })
          .from(schema.deal_memo)
          // The same events as the list's "Ausstehend" filter
          .where(and(notArchived(), eq(schema.deal_memo.status, 'pending'))),
        db
          .select({ n: count() })
          .from(schema.deal_memo)
          .where(
            and(
              notArchived(),
              ne(schema.deal_memo.status, 'cancelled'),
              gte(schema.deal_memo.date, monthStartStr),
              lt(schema.deal_memo.date, nextMonthStartStr)
            )
          ),
        db
          .select({
            n: count(),
            cents: sql<number>`coalesce(sum(CASE WHEN ${schema.invoice.currency} = 'EUR'
              THEN max(${schema.invoice.total_gross_cents} - ${invoicePaidCents}, 0) END), 0)`
          })
          .from(schema.invoice)
          // What is still to come in, in euros (other currencies only count).
          // Drafts aren't billed yet; Stornorechnungen offset their invoice
          // and are never open
          .where(
            and(
              inArray(schema.invoice.status, ['issued', 'overdue']),
              eq(schema.invoice.kind, 'invoice')
            )
          ),
        // The same invoices as the Dashboard's overdue list (local day)
        db.select({ n: count() }).from(schema.invoice).where(overdueInvoiceWhere(todayStr)),
        db.select({ n: count() }).from(schema.band),
        db.select({ n: count() }).from(schema.venue),
        db.select({ n: count() }).from(schema.company),
        db.select({ n: count() }).from(schema.person)
      ])

    return {
      upcomingNext7Days: upcoming.map((event) => ({
        id: event.id,
        name: event.name,
        date: event.date,
        status: event.status ?? 'pending',
        bandName: event.bandName ?? '-',
        venueName: event.venueName
      })),
      pendingEventsCount: pending[0]?.n ?? 0,
      eventsThisMonthCount: thisMonth[0]?.n ?? 0,
      openInvoicesCount: openInvoices[0]?.n ?? 0,
      overdueInvoicesCount: overdue[0]?.n ?? 0,
      openInvoiceAmount: fromCents(openInvoices[0]?.cents ?? 0),
      directory: {
        bands: bands[0]?.n ?? 0,
        venues: venues[0]?.n ?? 0,
        companies: companies[0]?.n ?? 0,
        persons: persons[0]?.n ?? 0
      }
    }
  }
}
