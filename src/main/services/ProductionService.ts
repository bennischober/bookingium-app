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
  PassKind,
  RightsSociety,
  TaskCategory,
  type ActDto,
  type AddActInput,
  type CreateProductionInput,
  type PlaceActInput,
  type ProductionDto,
  type ProductionListItemDto,
  type SaveBudgetLineInput,
  type SavePassInput,
  type SaveShiftInput,
  type SaveStageInput,
  type SaveTaskInput,
  type SaveTicketReportInput,
  type SetActCheckInput,
  type UpdateProductionInput,
  type ProductionFolderDto
} from '../api/schemas/production.schema'
import { localIsoDate } from '../utils/localDate'
import { basename, extname, relative } from 'path'
import { readFile, stat } from 'fs/promises'
import { expandPaths } from './ShowFolderService'
import { fileText } from '../showfolder/fileText'
import { bandOfFile, type FolderBand } from '../production/sortFolder'

/** A festival folder: acts in subfolders, a few levels deep, many files */
const FOLDER_DEPTH = 4
const FOLDER_FILES = 400
/** Only the start of a file is searched for a band's name */
const OPENING_CHARS = 4000
const TEXT_EXTENSIONS = new Set(['.pdf', '.eml', '.docx', '.txt', '.pages'])

/** The opening text of a document, '' for anything else or unreadable */
async function openingText(path: string): Promise<string> {
  const extension = extname(path).toLowerCase()
  if (!TEXT_EXTENSIONS.has(extension)) return ''
  try {
    if ((await stat(path)).size > 25 * 1024 * 1024) return ''
    return (await fileText(extension, await readFile(path))).text.slice(0, OPENING_CHARS)
  } catch {
    return ''
  }
}

/** A duty shows as due on the dashboard this many days before its date */
export const DUE_DAYS = 7

// Own events (Eigenveranstaltung): assembles the event page and starts a new event with the
// duties and collecting society of the promoter's country

@injectable()
export class ProductionService {
  constructor(@inject(ProductionRepository) private repository: ProductionRepository) {}

  /** @param today due duties are those due within DUE_DAYS of it */
  list(today: string = localIsoDate()): ProductionListItemDto[] {
    const [year, month, day] = today.split('-').map(Number)
    const dueBy = localIsoDate(new Date(year, month - 1, day + DUE_DAYS))
    return this.repository.list(dueBy).map((row) => ({
      id: row.production.id,
      name: row.production.name,
      startDate: row.production.start_date,
      endDate: row.production.end_date,
      venueName: row.venueName,
      actCount: Number(row.actCount),
      openTasks: Number(row.openTasks),
      dueTasks: Number(row.dueTasks),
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

    const tickets = this.repository.ticketReports(id).map((report) => ({
      id: report.id,
      reportDate: report.report_date,
      sold: report.sold,
      revenue: report.revenue_cents === null ? null : fromCents(report.revenue_cents),
      note: report.note
    }))
    const ticketRevenueCents = this.repository.ticketReports(id)[0]?.revenue_cents ?? 0
    const incomePlannedCents =
      cents('income', 'planned_cents') + (production.ticket_plan_cents ?? 0)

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
      passes: this.repository.passes(id).map((pass) => ({
        id: pass.id,
        eventId: pass.deal_memo_id,
        name: pass.name,
        kind: PassKind.catch('guest').parse(pass.kind),
        date: pass.date,
        issued: pass.issued
      })),
      shifts: this.repository.shifts(id).map((shift) => ({
        id: shift.id,
        date: shift.date,
        start: shift.start,
        end: shift.end,
        area: shift.area,
        needed: shift.needed,
        helpers: shift.helpers.split('\n').filter((name) => name.trim() !== '')
      })),
      tickets,
      summary: {
        fees: fromCents(feeCents),
        expensePlanned: fromCents(cents('expense', 'planned_cents')),
        expenseActual: fromCents(cents('expense', 'actual_cents')),
        incomePlanned: fromCents(incomePlannedCents),
        incomeActual: fromCents(cents('income', 'actual_cents') + ticketRevenueCents),
        resultPlanned: fromCents(incomePlannedCents - cents('expense', 'planned_cents') - feeCents),
        withholding: fromCents(withholdingTotal),
        ticketPlan:
          production.ticket_plan_cents === null ? null : fromCents(production.ticket_plan_cents),
        ticketRevenue: fromCents(ticketRevenueCents)
      }
    }
  }

  update(input: UpdateProductionInput) {
    const current = this.repository.get(input.id)?.production
    if (!current) throw new Error('Event nicht gefunden')
    const start = input.startDate ?? current.start_date
    const end = input.endDate ?? current.end_date
    if (end < start) throw new Error('Das Ende liegt vor dem Beginn')
    // Shorter days must not leave acts or shifts outside the event (they would drop out of view)
    const outside = this.repository
      .acts(input.id)
      .filter((act) => act.date < start || act.date > end)
    if (outside.length > 0) {
      throw new Error(
        `Acts liegen außerhalb der neuen Tage: ${outside.map((act) => act.bandName).join(', ')}`
      )
    }
    const outsideShifts = this.repository
      .shifts(input.id)
      .filter((shift) => shift.date < start || shift.date > end)
    if (outsideShifts.length > 0) {
      throw new Error(
        `Helferschichten liegen außerhalb der neuen Tage: ${outsideShifts.map((shift) => shift.area).join(', ')}`
      )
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

  /**
   * "Ordner einlesen" of an own event: the folder's files sorted by act (the band named in the
   * path, the file name or the opening text), files of stored bands that are no act yet, and the
   * rest. Each act's files then go through the show folder import of its page.
   */
  async sortFolder(productionId: number, paths: string[]): Promise<ProductionFolderDto> {
    const acts = this.get(productionId).acts
    const actBands = new Set(acts.map((act) => act.bandId))
    const bands: FolderBand[] = [
      ...acts.map((act) => ({ bandId: act.bandId, bandName: act.bandName, eventId: act.eventId })),
      ...this.repository
        .bands()
        .filter((band) => !actBands.has(band.id))
        .map((band) => ({ bandId: band.id, bandName: band.name, eventId: null }))
    ]
    const files = await expandPaths(paths, FOLDER_DEPTH, FOLDER_FILES)
    const byBand = new Map<number, { band: FolderBand; paths: string[] }>()
    const unmatched: string[] = []
    for (const path of files) {
      // the part below the dropped folder ("Acts/Die Beispiele/Vertrag.pdf") says the most
      const root = paths.find((p) => path.startsWith(p) && path !== p)
      const shown = root ? relative(root, path) : basename(path)
      let band = bandOfFile({ path: shown }, bands)
      if (!band) band = bandOfFile({ path: shown, text: await openingText(path) }, bands)
      if (!band) {
        unmatched.push(path)
        continue
      }
      const entry = byBand.get(band.bandId) ?? { band, paths: [] }
      entry.paths.push(path)
      byBand.set(band.bandId, entry)
    }
    const entries = [...byBand.values()].map(({ band, paths }) => ({
      bandId: band.bandId,
      bandName: band.bandName,
      eventId: band.eventId,
      paths
    }))
    return {
      acts: entries.filter((entry) => entry.eventId !== null),
      newBands: entries.filter((entry) => entry.eventId === null),
      unmatched: unmatched.map((path) => ({ path, name: basename(path) }))
    }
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

  savePass(input: SavePassInput) {
    this.repository.savePass(input)
  }

  setPassIssued(id: number, issued: boolean) {
    this.repository.setPassIssued(id, issued)
  }

  deletePass(id: number) {
    this.repository.deletePass(id)
  }

  saveShift(input: SaveShiftInput) {
    this.repository.saveShift(input)
  }

  deleteShift(id: number) {
    this.repository.deleteShift(id)
  }

  saveTicketReport(input: SaveTicketReportInput) {
    this.repository.saveTicketReport(input)
  }

  deleteTicketReport(id: number) {
    this.repository.deleteTicketReport(id)
  }
}
