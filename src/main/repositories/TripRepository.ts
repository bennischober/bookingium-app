import { injectable } from 'tsyringe'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'

// #225 step 2: business trips and the receipts that belong to them

type TripInsert = typeof schema.trip.$inferInsert

@injectable()
export class TripRepository {
  list() {
    return db
      .select({ trip: schema.trip, companyName: schema.company.name })
      .from(schema.trip)
      .leftJoin(schema.company, eq(schema.company.id, schema.trip.company_id))
      .orderBy(desc(schema.trip.start_at), desc(schema.trip.id))
      .all()
  }

  getById(id: number) {
    return db
      .select({ trip: schema.trip, companyName: schema.company.name })
      .from(schema.trip)
      .leftJoin(schema.company, eq(schema.company.id, schema.trip.company_id))
      .where(eq(schema.trip.id, id))
      .get()
  }

  create(values: TripInsert): number {
    return db.insert(schema.trip).values(values).returning({ id: schema.trip.id }).get().id
  }

  update(id: number, values: Partial<TripInsert>): void {
    db.update(schema.trip)
      .set({ ...values, updated_at: sql`datetime('now')` })
      .where(eq(schema.trip.id, id))
      .run()
  }

  /** A person's address as printed lines ("Musterweg 1", "12345 Musterstadt"); [] without one */
  travellerAddress(personId: number): string[] {
    const address = db
      .select({ address: schema.address })
      .from(schema.person)
      .innerJoin(schema.address, eq(schema.address.id, schema.person.address_id))
      .where(eq(schema.person.id, personId))
      .get()?.address
    if (!address) return []
    return [
      [address.street, address.street_number].filter(Boolean).join(' '),
      [address.zip_code, address.city].filter(Boolean).join(' '),
      address.country_code && address.country_code !== 'DE' ? address.country : ''
    ].filter(Boolean)
  }

  /** The stored image of a person's signature; '' without one */
  travellerSignaturePath(personId: number): string {
    return (
      db
        .select({ path: schema.person.signature_path })
        .from(schema.person)
        .where(eq(schema.person.id, personId))
        .get()?.path ?? ''
    )
  }

  /** The receipts go back to the list on their own (trip_id set null); a report stays a receipt */
  delete(id: number): void {
    db.transaction((tx) => {
      tx.update(schema.receipt)
        .set({ trip_report: false })
        .where(and(eq(schema.receipt.trip_id, id), eq(schema.receipt.trip_report, true)))
        .run()
      tx.delete(schema.trip).where(eq(schema.trip.id, id)).run()
    })
  }

  /** The trip's receipts (not its report), by date */
  receipts(tripId: number) {
    return db
      .select({ receipt: schema.receipt, supplierCompanyName: schema.company.name })
      .from(schema.receipt)
      .leftJoin(schema.company, eq(schema.company.id, schema.receipt.supplier_company_id))
      .where(and(eq(schema.receipt.trip_id, tripId), eq(schema.receipt.trip_report, false)))
      .orderBy(schema.receipt.receipt_date, schema.receipt.id)
      .all()
  }

  /** The trip's generated report, with whether it went to DATEV */
  report(tripId: number) {
    return db
      .select({
        receipt: schema.receipt,
        // Names written out: drizzle drops the table of a column in a select from one table
        sent: sql<number>`EXISTS (SELECT 1 FROM "datev_transfer" "dt"
          WHERE "dt"."receipt_id" = "receipt"."id" AND "dt"."status" = 'sent')`,
        any: sql<number>`EXISTS (SELECT 1 FROM "datev_transfer" "dt"
          WHERE "dt"."receipt_id" = "receipt"."id")`
      })
      .from(schema.receipt)
      .where(and(eq(schema.receipt.trip_id, tripId), eq(schema.receipt.trip_report, true)))
      .orderBy(desc(schema.receipt.id))
      .get()
  }

  /** Receipts that belong to no trip, for "Beleg zuordnen" */
  unassignedReceipts() {
    return db
      .select({ receipt: schema.receipt, supplierCompanyName: schema.company.name })
      .from(schema.receipt)
      .leftJoin(schema.company, eq(schema.company.id, schema.receipt.supplier_company_id))
      .where(isNull(schema.receipt.trip_id))
      .orderBy(desc(schema.receipt.receipt_date), desc(schema.receipt.id))
      .limit(200)
      .all()
  }

  assignReceipt(receiptId: number, tripId: number | null): void {
    db.update(schema.receipt)
      .set({ trip_id: tripId, updated_at: sql`datetime('now')` })
      .where(and(eq(schema.receipt.id, receiptId), eq(schema.receipt.trip_report, false)))
      .run()
  }

  markReport(receiptId: number, tripId: number): void {
    db.update(schema.receipt)
      .set({ trip_id: tripId, trip_report: true })
      .where(eq(schema.receipt.id, receiptId))
      .run()
  }
}
