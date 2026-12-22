import { injectable } from 'tsyringe'
import { and, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'
import type { ShowResultInput } from '../api/schemas/show_result.schema'

/** The shows of a result and the receipts and trips assigned to them or to their tour */
@injectable()
export class ShowResultRepository {
  shows(scope: ShowResultInput) {
    const memo = schema.deal_memo
    return db
      .select({
        id: memo.id,
        bandId: memo.band_id,
        status: memo.status,
        guaranteeCents: memo.guarantee_cents,
        settlement: schema.event_settlement.data
      })
      .from(memo)
      .leftJoin(schema.event_settlement, eq(schema.event_settlement.deal_memo_id, memo.id))
      .where('tour' in scope ? eq(memo.tour, scope.tour) : eq(memo.id, scope.eventId))
      .all()
  }

  /** Receipts count on their own unless they belong to a trip, which counts them */
  receipts(eventIds: number[], tour: string) {
    const receipt = schema.receipt
    return db
      .select({ receipt, supplierCompanyName: schema.company.name })
      .from(receipt)
      .leftJoin(schema.company, eq(schema.company.id, receipt.supplier_company_id))
      .where(
        and(
          isNull(receipt.trip_id),
          or(inArray(receipt.deal_memo_id, eventIds), tour ? eq(receipt.tour, tour) : undefined)
        )
      )
      .orderBy(receipt.receipt_date, receipt.id)
      .all()
  }

  tripIds(eventIds: number[], tour: string): number[] {
    const trip = schema.trip
    return db
      .select({ id: trip.id })
      .from(trip)
      .where(or(inArray(trip.deal_memo_id, eventIds), tour ? eq(trip.tour, tour) : undefined))
      .orderBy(trip.start_at, trip.id)
      .all()
      .map((row) => row.id)
  }

  /** Every show, newest first: costs often come in after it is over */
  events() {
    return db
      .select({ id: schema.deal_memo.id, name: schema.deal_memo.name, date: schema.deal_memo.date })
      .from(schema.deal_memo)
      .where(ne(schema.deal_memo.status, 'cancelled'))
      .orderBy(desc(schema.deal_memo.date), schema.deal_memo.id)
      .all()
  }

  tours(): string[] {
    return db
      .selectDistinct({ tour: schema.deal_memo.tour })
      .from(schema.deal_memo)
      .where(ne(schema.deal_memo.tour, ''))
      .orderBy(schema.deal_memo.tour)
      .all()
      .map((row) => row.tour)
  }
}
