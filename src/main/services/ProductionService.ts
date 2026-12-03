import { inject, injectable } from 'tsyringe'
import { ProductionRepository } from '../repositories/ProductionRepository'
import { countryCodeOf } from '../einvoice/codes'
import { fromCents } from '../einvoice/amounts'
import {
  applicableChecks,
  rightsSocietyOf,
  taskPresets,
  withholdingCents
} from '../production/obligations'
import {
  ActCheck,
  BudgetKind,
  RightsSociety,
  TaskCategory,
  type ActDto,
  type AddActInput,
  type CreateProductionInput,
  type PlaceActInput,
  type ProductionDto,
  type ProductionListItemDto,
  type SaveBudgetLineInput,
  type SaveStageInput,
  type SaveTaskInput,
  type SetActCheckInput,
  type UpdateProductionInput
} from '../api/schemas/production.schema'
import { localIsoDate } from '../utils/localDate'

// Own events (Eigenveranstaltung): assembles the event page and starts a new event with the
// duties and collecting society of the promoter's country

@injectable()
export class ProductionService {
  constructor(@inject(ProductionRepository) private repository: ProductionRepository) {}

  list(): ProductionListItemDto[] {
    return this.repository.list().map((row) => ({
      id: row.production.id,
      name: row.production.name,
      startDate: row.production.start_date,
      endDate: row.production.end_date,
      venueName: row.venueName,
      actCount: Number(row.actCount),
      openTasks: Number(row.openTasks),
      archived: row.production.archived_at !== null
    }))
  }

  private countryOf(organizerCompanyId: number | null) {
    const organizer = this.repository.organizer(organizerCompanyId)
    return {
      organizer,
      country: organizer
        ? (countryCodeOf(organizer.countryCode ?? '', organizer.country ?? '') ?? '')
        : ''
    }
  }

  create(input: CreateProductionInput): number {
    const { country } = this.countryOf(input.organizerCompanyId ?? null)
    return this.repository.create(
      input,
      rightsSocietyOf(country),
      taskPresets(country, input.startDate, input.endDate)
    )
  }

  get(id: number, today: string = localIsoDate()): ProductionDto {
    const row = this.repository.get(id)
    if (!row) throw new Error('Event nicht gefunden')
    const production = row.production
    const { organizer, country } = this.countryOf(production.organizer_company_id)

    const actRows = this.repository.acts(id)
    const done = new Map<number, ActCheck[]>()
    for (const check of this.repository.checks(actRows.map((act) => act.id))) {
      const item = ActCheck.safeParse(check.item)
      if (!item.success) continue
      done.set(check.deal_memo_id, [...(done.get(check.deal_memo_id) ?? []), item.data])
    }
    const acts: ActDto[] = actRows.map((act) => {
      const ticked = done.get(act.id) ?? []
      const withholding = withholdingCents(country, act.feeCents, act.foreignTaxResident)
      return {
        eventId: act.id,
        bandId: act.bandId,
        bandName: act.bandName,
        date: act.date,
        status: act.status,
        stageId: act.stageId,
        setStart: act.setStart,
        setEnd: act.setEnd,
        fee: act.feeCents === null ? null : fromCents(act.feeCents),
        foreignTaxResident: act.foreignTaxResident,
        withholding: withholding === null ? null : fromCents(withholding),
        done: ticked,
        open: applicableChecks(act.foreignTaxResident).filter((item) => !ticked.includes(item))
      }
    })

    const budget = this.repository.budget(id).map((line) => ({
      id: line.id,
      kind: BudgetKind.catch('expense').parse(line.kind),
      label: line.label,
      planned: fromCents(line.planned_cents),
      actual: line.actual_cents === null ? null : fromCents(line.actual_cents)
    }))
    const cents = (kind: BudgetKind, field: 'planned_cents' | 'actual_cents') =>
      this.repository
        .budget(id)
        .filter((line) => line.kind === kind)
        .reduce((sum, line) => sum + (line[field] ?? 0), 0)
    const feeCents = actRows.reduce((sum, act) => sum + (act.feeCents ?? 0), 0)
    const withholdingTotal = actRows.reduce(
      (sum, act) => sum + (withholdingCents(country, act.feeCents, act.foreignTaxResident) ?? 0),
      0
    )

    return {
      id: production.id,
      name: production.name,
      startDate: production.start_date,
      endDate: production.end_date,
      venueId: production.venue_id,
      venueName: row.venueName,
      organizerCompanyId: production.organizer_company_id,
      organizerName: organizer?.name ?? null,
      country,
      capacity: production.capacity,
      rightsSociety: RightsSociety.catch('none').parse(production.rights_society),
      notes: production.notes,
      archived: production.archived_at !== null,
      stages: this.repository.stages(id).map((stage) => ({
        id: stage.id,
        name: stage.name,
        position: stage.position
      })),
      acts,
      tasks: this.repository.tasks(id).map((task) => ({
        id: task.id,
        title: task.title,
        category: TaskCategory.catch('other').parse(task.category),
        dueDate: task.due_date,
        doneAt: task.done_at,
        notes: task.notes,
        overdue: task.done_at === null && task.due_date !== null && task.due_date < today
      })),
      budget,
      summary: {
        fees: fromCents(feeCents),
        expensePlanned: fromCents(cents('expense', 'planned_cents')),
        expenseActual: fromCents(cents('expense', 'actual_cents')),
        incomePlanned: fromCents(cents('income', 'planned_cents')),
        incomeActual: fromCents(cents('income', 'actual_cents')),
        resultPlanned: fromCents(
          cents('income', 'planned_cents') - cents('expense', 'planned_cents') - feeCents
        ),
        withholding: fromCents(withholdingTotal)
      }
    }
  }

  update(input: UpdateProductionInput) {
    if (input.startDate && input.endDate && input.endDate < input.startDate) {
      throw new Error('Das Ende liegt vor dem Beginn')
    }
    this.repository.update(input)
  }

  delete(id: number) {
    this.repository.delete(id)
  }

  saveStage(input: SaveStageInput) {
    this.repository.saveStage(input)
  }

  deleteStage(id: number) {
    this.repository.deleteStage(id)
  }

  addAct(input: AddActInput): number {
    return this.repository.addAct(input)
  }

  placeAct(input: PlaceActInput) {
    this.repository.placeAct(input)
  }

  setActCheck(input: SetActCheckInput) {
    this.repository.setCheck(input.eventId, input.item, input.done)
  }

  saveTask(input: SaveTaskInput) {
    this.repository.saveTask(input)
  }

  setTaskDone(id: number, done: boolean) {
    this.repository.setTaskDone(id, done)
  }

  deleteTask(id: number) {
    this.repository.deleteTask(id)
  }

  saveBudgetLine(input: SaveBudgetLineInput) {
    this.repository.saveBudgetLine(input)
  }

  deleteBudgetLine(id: number) {
    this.repository.deleteBudgetLine(id)
  }
}
