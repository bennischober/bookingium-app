import { injectable } from 'tsyringe'
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '../db'
import { schema } from '../db/schema'
import { sqlTimestamp } from '../db/timestamps'
import { toCents } from '../einvoice/amounts'
import type {
  ActCheck,
  AddActInput,
  CreateProductionInput,
  PlaceActInput,
  RightsSociety,
  SaveBudgetLineInput,
  SavePassInput,
  SaveShiftInput,
  SaveStageInput,
  SaveTaskInput,
  SaveTicketReportInput,
  UpdateProductionInput
} from '../api/schemas/production.schema'
import type { TaskPreset } from '../production/obligations'
import { localIsoDate } from '../utils/localDate'

// Own events (Eigenveranstaltung): the event, its stages, acts (deal_memo with production_id),
// the promoter's checks per act, duties and budget

const p = schema.production

@injectable()
export class ProductionRepository {
  /** @param dueBy open duties due on or before this day count as due */
  list(dueBy: string) {
    const acts = sql<number>`(select count(*) from ${schema.deal_memo} where ${schema.deal_memo.production_id} = ${p.id})`
    const openTasks = sql<number>`(select count(*) from ${schema.production_task} where ${schema.production_task.production_id} = ${p.id} and ${schema.production_task.done_at} is null)`
    const dueTasks = sql<number>`(select count(*) from ${schema.production_task} where ${schema.production_task.production_id} = ${p.id} and ${schema.production_task.done_at} is null and ${schema.production_task.due_date} <= ${dueBy})`
    return db
      .select({
        production: p,
        venueName: schema.venue.name,
        actCount: acts,
        openTasks,
        dueTasks
      })
      .from(p)
      .leftJoin(schema.venue, eq(schema.venue.id, p.venue_id))
      .orderBy(sql`${p.start_date} desc`)
      .all()
  }

  /** Every stored band, for sorting a folder's files by act */
  bands() {
    return db.select({ id: schema.band.id, name: schema.band.name }).from(schema.band).all()
  }

  get(id: number) {
    return db
      .select({ production: p, venueName: schema.venue.name })
      .from(p)
      .leftJoin(schema.venue, eq(schema.venue.id, p.venue_id))
      .where(eq(p.id, id))
      .get()
  }

  /** The promoting company: the chosen one, else the default company; with its country */
  organizer(companyId: number | null) {
    return db
      .select({
        id: schema.company.id,
        name: schema.company.name,
        countryCode: schema.address.country_code,
        country: schema.address.country
      })
      .from(schema.company)
      .leftJoin(schema.address, eq(schema.address.id, schema.company.address_id))
      .where(
        companyId === null
          ? eq(schema.company.is_default_for_invoicing, true)
          : eq(schema.company.id, companyId)
      )
      .get()
  }

  create(input: CreateProductionInput, rightsSociety: RightsSociety, tasks: TaskPreset[]): number {
    return db.transaction((tx) => {
      const created = tx
        .insert(p)
        .values({
          name: input.name,
          start_date: input.startDate,
          end_date: input.endDate,
          venue_id: input.venueId ?? null,
          organizer_company_id: input.organizerCompanyId ?? null,
          capacity: input.capacity ?? null,
          rights_society: rightsSociety
        })
        .returning({ id: p.id })
        .get()
      tx.insert(schema.production_stage)
        .values({ production_id: created.id, name: 'Hauptbühne', position: 0 })
        .run()
      if (tasks.length > 0) {
        tx.insert(schema.production_task)
          .values(
            tasks.map((task, position) => ({
              production_id: created.id,
              title: task.title,
              category: task.category,
              due_date: task.dueDate,
              position
            }))
          )
          .run()
      }
      return created.id
    })
  }

  update(input: UpdateProductionInput) {
    const values: Partial<typeof p.$inferInsert> = { updated_at: sqlTimestamp() }
    if (input.name !== undefined) values.name = input.name
    if (input.startDate !== undefined) values.start_date = input.startDate
    if (input.endDate !== undefined) values.end_date = input.endDate
    if (input.venueId !== undefined) values.venue_id = input.venueId
    if (input.organizerCompanyId !== undefined)
      values.organizer_company_id = input.organizerCompanyId
    if (input.capacity !== undefined) values.capacity = input.capacity
    if (input.ticketPlan !== undefined)
      values.ticket_plan_cents = input.ticketPlan === null ? null : toCents(input.ticketPlan)
    if (input.rightsSociety !== undefined) values.rights_society = input.rightsSociety
    if (input.notes !== undefined) values.notes = input.notes
    if (input.archived !== undefined) values.archived_at = input.archived ? sqlTimestamp() : null
    db.update(p).set(values).where(eq(p.id, input.id)).run()
  }

  /** Deleting keeps no act behind: refused while the event still has acts */
  delete(id: number) {
    const act = db
      .select({ id: schema.deal_memo.id })
      .from(schema.deal_memo)
      .where(eq(schema.deal_memo.production_id, id))
      .get()
    if (act)
      throw new Error(
        'Das Event hat noch Acts: erst die Acts löschen – oder das Event archivieren.'
      )
    db.delete(p).where(eq(p.id, id)).run()
  }

  stages(productionId: number) {
    return db
      .select()
      .from(schema.production_stage)
      .where(eq(schema.production_stage.production_id, productionId))
      .orderBy(asc(schema.production_stage.position), asc(schema.production_stage.id))
      .all()
  }

  saveStage(input: SaveStageInput) {
    if (input.id) {
      db.update(schema.production_stage)
        .set({ name: input.name })
        .where(eq(schema.production_stage.id, input.id))
        .run()
      return
    }
    const position = this.stages(input.productionId).length
    db.insert(schema.production_stage)
      .values({ production_id: input.productionId, name: input.name, position })
      .run()
  }

  /** Its acts stay, without a stage */
  deleteStage(id: number) {
    db.delete(schema.production_stage).where(eq(schema.production_stage.id, id)).run()
  }

  acts(productionId: number) {
    return db
      .select({
        id: schema.deal_memo.id,
        bandId: schema.deal_memo.band_id,
        bandName: schema.band.name,
        date: schema.deal_memo.date,
        status: schema.deal_memo.status,
        stageId: schema.deal_memo.stage_id,
        setStart: schema.deal_memo.set_start,
        setEnd: schema.deal_memo.set_end,
        feeCents: schema.deal_memo.guarantee_cents,
        foreignTaxResident: schema.band.foreign_tax_resident
      })
      .from(schema.deal_memo)
      .innerJoin(schema.band, eq(schema.band.id, schema.deal_memo.band_id))
      .where(
        and(eq(schema.deal_memo.production_id, productionId), isNull(schema.deal_memo.archived_at))
      )
      .orderBy(asc(schema.deal_memo.date), asc(schema.deal_memo.set_start), asc(schema.band.name))
      .all()
  }

  checks(eventIds: number[]) {
    if (eventIds.length === 0) return []
    return db
      .select()
      .from(schema.production_act_check)
      .where(inArray(schema.production_act_check.deal_memo_id, eventIds))
      .all()
  }

  /** An act is an event of ours with us as the promoter, at the event's site */
  addAct(input: AddActInput): number {
    const production = this.get(input.productionId)
    if (!production) throw new Error('Event nicht gefunden')
    const band = db
      .select({ name: schema.band.name })
      .from(schema.band)
      .where(eq(schema.band.id, input.bandId))
      .get()
    if (!band) throw new Error('Band nicht gefunden')
    return db
      .insert(schema.deal_memo)
      .values({
        name: `${production.production.name}: ${band.name}`,
        date: input.date,
        band_id: input.bandId,
        venue_id: production.production.venue_id,
        status: 'pending',
        guarantee_cents: input.fee == null ? null : toCents(input.fee),
        production_id: input.productionId,
        // We promote it: the contract names our company as the promoter (Veranstalter)
        lopro_company_id: this.organizer(production.production.organizer_company_id)?.id ?? null,
        stage_id: input.stageId ?? null,
        set_start: input.setStart ?? null,
        set_end: input.setEnd ?? null
      })
      .returning({ id: schema.deal_memo.id })
      .get().id
  }

  placeAct(input: PlaceActInput) {
    const updated = db
      .update(schema.deal_memo)
      .set({
        date: input.date,
        stage_id: input.stageId,
        set_start: input.setStart,
        set_end: input.setEnd,
        updated_at: sqlTimestamp()
      })
      .where(eq(schema.deal_memo.id, input.eventId))
      .returning({ id: schema.deal_memo.id })
      .all()
    if (updated.length === 0) throw new Error('Act nicht gefunden')
  }

  setCheck(eventId: number, item: ActCheck, done: boolean) {
    if (done) {
      db.insert(schema.production_act_check)
        .values({ deal_memo_id: eventId, item })
        .onConflictDoNothing()
        .run()
    } else {
      db.delete(schema.production_act_check)
        .where(
          and(
            eq(schema.production_act_check.deal_memo_id, eventId),
            eq(schema.production_act_check.item, item)
          )
        )
        .run()
    }
  }

  tasks(productionId: number) {
    return db
      .select()
      .from(schema.production_task)
      .where(eq(schema.production_task.production_id, productionId))
      .orderBy(
        sql`${schema.production_task.due_date} is null`,
        asc(schema.production_task.due_date),
        asc(schema.production_task.position)
      )
      .all()
  }

  saveTask(input: SaveTaskInput) {
    const values = {
      title: input.title,
      category: input.category,
      due_date: input.dueDate,
      notes: input.notes
    }
    if (input.id) {
      db.update(schema.production_task)
        .set(values)
        .where(eq(schema.production_task.id, input.id))
        .run()
      return
    }
    const position = this.tasks(input.productionId).length
    db.insert(schema.production_task)
      .values({ ...values, production_id: input.productionId, position })
      .run()
  }

  setTaskDone(id: number, done: boolean) {
    db.update(schema.production_task)
      .set({ done_at: done ? localIsoDate() : null })
      .where(eq(schema.production_task.id, id))
      .run()
  }

  deleteTask(id: number) {
    db.delete(schema.production_task).where(eq(schema.production_task.id, id)).run()
  }

  budget(productionId: number) {
    return db
      .select()
      .from(schema.production_budget_line)
      .where(eq(schema.production_budget_line.production_id, productionId))
      .orderBy(asc(schema.production_budget_line.position), asc(schema.production_budget_line.id))
      .all()
  }

  saveBudgetLine(input: SaveBudgetLineInput) {
    const values = {
      kind: input.kind,
      label: input.label,
      planned_cents: toCents(input.planned),
      actual_cents: input.actual === null ? null : toCents(input.actual)
    }
    if (input.id) {
      db.update(schema.production_budget_line)
        .set(values)
        .where(eq(schema.production_budget_line.id, input.id))
        .run()
      return
    }
    const position = this.budget(input.productionId).length
    db.insert(schema.production_budget_line)
      .values({ ...values, production_id: input.productionId, position })
      .run()
  }

  deleteBudgetLine(id: number) {
    db.delete(schema.production_budget_line).where(eq(schema.production_budget_line.id, id)).run()
  }

  passes(productionId: number) {
    return db
      .select()
      .from(schema.production_pass)
      .where(eq(schema.production_pass.production_id, productionId))
      .orderBy(asc(schema.production_pass.kind), asc(schema.production_pass.name))
      .all()
  }

  savePass(input: SavePassInput) {
    const values = {
      deal_memo_id: input.eventId,
      name: input.name,
      kind: input.kind,
      date: input.date
    }
    if (input.id) {
      db.update(schema.production_pass)
        .set(values)
        .where(eq(schema.production_pass.id, input.id))
        .run()
      return
    }
    db.insert(schema.production_pass)
      .values({ ...values, production_id: input.productionId })
      .run()
  }

  setPassIssued(id: number, issued: boolean) {
    db.update(schema.production_pass).set({ issued }).where(eq(schema.production_pass.id, id)).run()
  }

  deletePass(id: number) {
    db.delete(schema.production_pass).where(eq(schema.production_pass.id, id)).run()
  }

  shifts(productionId: number) {
    return db
      .select()
      .from(schema.production_shift)
      .where(eq(schema.production_shift.production_id, productionId))
      .orderBy(
        asc(schema.production_shift.date),
        asc(schema.production_shift.start),
        asc(schema.production_shift.area)
      )
      .all()
  }

  saveShift(input: SaveShiftInput) {
    const values = {
      date: input.date,
      start: input.start,
      end: input.end,
      area: input.area,
      needed: input.needed,
      helpers: input.helpers.join('\n')
    }
    if (input.id) {
      db.update(schema.production_shift)
        .set(values)
        .where(eq(schema.production_shift.id, input.id))
        .run()
      return
    }
    db.insert(schema.production_shift)
      .values({ ...values, production_id: input.productionId })
      .run()
  }

  deleteShift(id: number) {
    db.delete(schema.production_shift).where(eq(schema.production_shift.id, id)).run()
  }

  /** Newest first */
  ticketReports(productionId: number) {
    return db
      .select()
      .from(schema.production_ticket_report)
      .where(eq(schema.production_ticket_report.production_id, productionId))
      .orderBy(desc(schema.production_ticket_report.report_date))
      .all()
  }

  /** One report per day: a second one on the same day replaces it */
  saveTicketReport(input: SaveTicketReportInput) {
    const values = {
      sold: input.sold,
      revenue_cents: input.revenue === null ? null : toCents(input.revenue),
      note: input.note
    }
    db.insert(schema.production_ticket_report)
      .values({ ...values, production_id: input.productionId, report_date: input.reportDate })
      .onConflictDoUpdate({
        target: [
          schema.production_ticket_report.production_id,
          schema.production_ticket_report.report_date
        ],
        set: values
      })
      .run()
  }

  deleteTicketReport(id: number) {
    db.delete(schema.production_ticket_report)
      .where(eq(schema.production_ticket_report.id, id))
      .run()
  }
}
