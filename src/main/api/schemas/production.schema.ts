import { z } from 'zod'
import { t } from '../../i18n/translate'

// Own events (Eigenveranstaltung): a festival or show we promote. The acts are events
// (deal_memo) with production_id; this file holds the event, its stages, the promoter's checks
// per act, its duties and its budget.

/** Collecting society the music is reported to */
export const RightsSociety = z.enum(['gema', 'akm', 'suisa', 'none'])
export type RightsSociety = z.infer<typeof RightsSociety>

export const RIGHTS_SOCIETY_LABELS: Record<RightsSociety, string> = {
  gema: 'GEMA',
  akm: 'AKM',
  suisa: 'SUISA',
  none: t('Keine')
}

/** What the promoter needs from an act or does for it, in working order */
export const ActCheck = z.enum([
  'contract',
  'deposit',
  'rider',
  'stage_plot',
  'input_list',
  'crew_list',
  'arrival',
  'hotel',
  'setlist',
  'invoice',
  'withholding',
  'paid'
])
export type ActCheck = z.infer<typeof ActCheck>

export const ACT_CHECK_LABELS: Record<ActCheck, string> = {
  contract: t('Vertrag unterschrieben'),
  deposit: t('Anzahlung bezahlt'),
  rider: t('Rider'),
  stage_plot: t('Stageplot'),
  input_list: t('Input-Liste'),
  crew_list: t('Crewliste (Pässe)'),
  arrival: t('Anreise & Zeiten'),
  hotel: t('Hotel'),
  setlist: t('Setlist (GEMA/AKM)'),
  invoice: t('Rechnung erhalten'),
  withholding: t('Abzugsteuer angemeldet'),
  paid: t('Gage bezahlt')
}

export const TaskCategory = z.enum(['permit', 'safety', 'rights', 'tax', 'insurance', 'other'])
export type TaskCategory = z.infer<typeof TaskCategory>

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  permit: t('Genehmigung'),
  safety: t('Sicherheit'),
  rights: t('Musikrechte'),
  tax: t('Steuern & Abgaben'),
  insurance: t('Versicherung'),
  other: t('Sonstiges')
}

/** Who a pass (wristband, laminate) is for */
export const PassKind = z.enum(['artist', 'crew', 'guest', 'press', 'staff'])
export type PassKind = z.infer<typeof PassKind>

export const PASS_KIND_LABELS: Record<PassKind, string> = {
  artist: t('Artist'),
  crew: t('Crew'),
  guest: t('Gast'),
  press: t('Presse'),
  staff: t('Personal')
}

export const BudgetKind = z.enum(['income', 'expense'])
export type BudgetKind = z.infer<typeof BudgetKind>

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum als JJJJ-MM-TT')
const Time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Uhrzeit als HH:MM')
  .nullable()
const Id = z.number().int().positive()

// ========================================
// Output
// ========================================

export const ProductionListItemDto = z.object({
  id: z.number(),
  name: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  venueName: z.string().nullable(),
  actCount: z.number(),
  openTasks: z.number(),
  /** open duties overdue or due within the next DUE_DAYS days */
  dueTasks: z.number(),
  archived: z.boolean()
})
export type ProductionListItemDto = z.infer<typeof ProductionListItemDto>

export const StageDto = z.object({ id: z.number(), name: z.string(), position: z.number() })
export type StageDto = z.infer<typeof StageDto>

export const ActDto = z.object({
  eventId: z.number(),
  bandId: z.number(),
  bandName: z.string(),
  date: z.string(),
  status: z.string(),
  stageId: z.number().nullable(),
  setStart: z.string().nullable(),
  setEnd: z.string().nullable(),
  /** Agreed fee, net in euro; null = not agreed */
  fee: z.number().nullable(),
  /** The act lives abroad: withholding tax applies (§ 50a EStG / § 99 EStG AT) */
  foreignTaxResident: z.boolean(),
  /** Withholding tax on the fee in euro, null when none applies */
  withholding: z.number().nullable(),
  done: z.array(ActCheck),
  /** The checks that apply to this act and are not done, in working order */
  open: z.array(ActCheck)
})
export type ActDto = z.infer<typeof ActDto>

export const TaskDto = z.object({
  id: z.number(),
  title: z.string(),
  category: TaskCategory,
  dueDate: z.string().nullable(),
  doneAt: z.string().nullable(),
  notes: z.string(),
  overdue: z.boolean()
})
export type TaskDto = z.infer<typeof TaskDto>

export const BudgetLineDto = z.object({
  id: z.number(),
  kind: BudgetKind,
  label: z.string(),
  planned: z.number(),
  actual: z.number().nullable()
})
export type BudgetLineDto = z.infer<typeof BudgetLineDto>

export const PassDto = z.object({
  id: z.number(),
  /** The act it belongs to (its crew, its guest list), null for the event's own */
  eventId: z.number().nullable(),
  name: z.string(),
  kind: PassKind,
  /** The day it is valid on, null for every day */
  date: z.string().nullable(),
  issued: z.boolean()
})
export type PassDto = z.infer<typeof PassDto>

export const ShiftDto = z.object({
  id: z.number(),
  date: z.string(),
  start: z.string(),
  end: z.string(),
  area: z.string(),
  needed: z.number(),
  /** Names of the helpers, one each */
  helpers: z.array(z.string())
})
export type ShiftDto = z.infer<typeof ShiftDto>

export const TicketReportDto = z.object({
  id: z.number(),
  reportDate: z.string(),
  sold: z.number(),
  /** Gross revenue in euro, null when not reported */
  revenue: z.number().nullable(),
  note: z.string()
})
export type TicketReportDto = z.infer<typeof TicketReportDto>

export const BudgetSummaryDto = z.object({
  /** Sum of the acts' agreed fees */
  fees: z.number(),
  expensePlanned: z.number(),
  expenseActual: z.number(),
  incomePlanned: z.number(),
  incomeActual: z.number(),
  /** Income minus expenses (fees included), planned */
  resultPlanned: z.number(),
  withholding: z.number(),
  /** Planned gross ticket revenue (counted in incomePlanned); null = not planned */
  ticketPlan: z.number().nullable(),
  /** Gross ticket revenue of the latest sales report (counted in incomeActual) */
  ticketRevenue: z.number()
})
export type BudgetSummaryDto = z.infer<typeof BudgetSummaryDto>

export const ProductionDto = z.object({
  id: z.number(),
  name: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  venueId: z.number().nullable(),
  venueName: z.string().nullable(),
  organizerCompanyId: z.number().nullable(),
  /** The promoting company as used: the chosen one, else the default company */
  organizerName: z.string().nullable(),
  /** ISO country of the promoting company ('' unknown, treated as Germany) */
  country: z.string(),
  capacity: z.number().nullable(),
  rightsSociety: RightsSociety,
  notes: z.string(),
  archived: z.boolean(),
  stages: z.array(StageDto),
  acts: z.array(ActDto),
  tasks: z.array(TaskDto),
  budget: z.array(BudgetLineDto),
  passes: z.array(PassDto),
  shifts: z.array(ShiftDto),
  /** Sales reports, newest first; the first one is the current state */
  tickets: z.array(TicketReportDto),
  summary: BudgetSummaryDto
})
export type ProductionDto = z.infer<typeof ProductionDto>

// ========================================
// Input
// ========================================

export const CreateProductionInput = z
  .object({
    name: z.string().trim().min(1, 'Name ist erforderlich'),
    startDate: IsoDate,
    endDate: IsoDate,
    venueId: Id.nullable().optional(),
    organizerCompanyId: Id.nullable().optional(),
    capacity: z.number().int().positive().nullable().optional()
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: 'Das Ende liegt vor dem Beginn',
    path: ['endDate']
  })
export type CreateProductionInput = z.infer<typeof CreateProductionInput>

export const UpdateProductionInput = z.object({
  id: Id,
  name: z.string().trim().min(1, 'Name ist erforderlich').optional(),
  startDate: IsoDate.optional(),
  endDate: IsoDate.optional(),
  venueId: Id.nullable().optional(),
  organizerCompanyId: Id.nullable().optional(),
  capacity: z.number().int().positive().nullable().optional(),
  ticketPlan: z.number().nonnegative().nullable().optional(),
  rightsSociety: RightsSociety.optional(),
  notes: z.string().optional(),
  archived: z.boolean().optional()
})
export type UpdateProductionInput = z.infer<typeof UpdateProductionInput>

export const SaveStageInput = z.object({
  id: Id.optional(),
  productionId: Id,
  name: z.string().trim().min(1, 'Name ist erforderlich')
})
export type SaveStageInput = z.infer<typeof SaveStageInput>

export const SortFolderInput = z.object({
  productionId: Id,
  /** Dropped or picked files and folders */
  paths: z.array(z.string().min(1)).min(1).max(200)
})
export type SortFolderInput = z.infer<typeof SortFolderInput>

const FolderGroup = z.object({
  bandId: z.number(),
  bandName: z.string(),
  /** The act's event; null for a stored band that is no act of this event yet */
  eventId: z.number().nullable(),
  paths: z.array(z.string())
})

/** An own event's folder sorted by act */
export const ProductionFolderDto = z.object({
  acts: z.array(FolderGroup),
  newBands: z.array(FolderGroup),
  unmatched: z.array(z.object({ path: z.string(), name: z.string() }))
})
export type ProductionFolderDto = z.infer<typeof ProductionFolderDto>

export const AddActInput = z.object({
  productionId: Id,
  bandId: Id,
  date: IsoDate,
  stageId: Id.nullable().optional(),
  setStart: Time.optional(),
  setEnd: Time.optional(),
  fee: z.number().nonnegative().nullable().optional()
})
export type AddActInput = z.infer<typeof AddActInput>

export const PlaceActInput = z.object({
  eventId: Id,
  date: IsoDate,
  stageId: Id.nullable(),
  setStart: Time,
  setEnd: Time
})
export type PlaceActInput = z.infer<typeof PlaceActInput>

export const SetActCheckInput = z.object({ eventId: Id, item: ActCheck, done: z.boolean() })
export type SetActCheckInput = z.infer<typeof SetActCheckInput>

export const SaveTaskInput = z.object({
  id: Id.optional(),
  productionId: Id,
  title: z.string().trim().min(1, 'Titel ist erforderlich'),
  category: TaskCategory,
  dueDate: IsoDate.nullable(),
  notes: z.string().default('')
})
export type SaveTaskInput = z.infer<typeof SaveTaskInput>

export const SetTaskDoneInput = z.object({ id: Id, done: z.boolean() })
export type SetTaskDoneInput = z.infer<typeof SetTaskDoneInput>

export const SaveBudgetLineInput = z.object({
  id: Id.optional(),
  productionId: Id,
  kind: BudgetKind,
  label: z.string().trim().min(1, 'Bezeichnung ist erforderlich'),
  planned: z.number().nonnegative(),
  actual: z.number().nonnegative().nullable()
})
export type SaveBudgetLineInput = z.infer<typeof SaveBudgetLineInput>

export const SavePassInput = z.object({
  id: Id.optional(),
  productionId: Id,
  eventId: Id.nullable(),
  name: z.string().trim().min(1, 'Name ist erforderlich'),
  kind: PassKind,
  date: IsoDate.nullable()
})
export type SavePassInput = z.infer<typeof SavePassInput>

export const SetPassIssuedInput = z.object({ id: Id, issued: z.boolean() })
export type SetPassIssuedInput = z.infer<typeof SetPassIssuedInput>

const ShiftTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Uhrzeit als HH:MM')

export const SaveShiftInput = z.object({
  id: Id.optional(),
  productionId: Id,
  date: IsoDate,
  start: ShiftTime,
  end: ShiftTime,
  area: z.string().trim().min(1, 'Bereich ist erforderlich'),
  needed: z.number().int().min(1).max(500),
  helpers: z.array(z.string().trim().min(1)).default([])
})
export type SaveShiftInput = z.infer<typeof SaveShiftInput>

export const SaveTicketReportInput = z.object({
  productionId: Id,
  reportDate: IsoDate,
  sold: z.number().int().nonnegative(),
  revenue: z.number().nonnegative().nullable(),
  note: z.string().default('')
})
export type SaveTicketReportInput = z.infer<typeof SaveTicketReportInput>
