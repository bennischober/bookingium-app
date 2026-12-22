import { inject, injectable } from 'tsyringe'
import { InvoiceRepository } from '../repositories/InvoiceRepository'
import { EventInvoiceRepository } from '../repositories/EventInvoiceRepository'
import { InvoiceEmailRepository } from '../repositories/InvoiceEmailRepository'
import { InvoiceSettingsRepository } from '../repositories/InvoiceSettingsRepository'
import { paymentBehaviour } from '../payment/paymentBehaviour'
import { localIsoDate } from '../utils/localDate'
import { scheduleFollowUpCalendarUpdate } from './CalendarFeedService'
import {
  canChangeInvoiceStatus,
  canRemind,
  isInvoiceLocked,
  type CreateInvoiceInput,
  type CreateInvoiceForDealMemoInput,
  type CreateInvoiceFromEventInput,
  type InvoiceEmailKind,
  type InvoiceKind,
  type InvoiceStatus,
  type SetInvoiceNumberingInput,
  type UpsertCompanyInvoiceSettingsInput,
  type UpdateInvoiceInput
} from '../api/schemas/invoice.schema'
import type { InvoiceListInput } from '../api/schemas/invoice.schema'

const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Entwurf',
  issued: 'gestellt',
  paid: 'bezahlt',
  overdue: 'überfällig',
  cancelled: 'storniert'
}

@injectable()
export class InvoiceService {
  constructor(
    @inject(InvoiceRepository) private invoiceRepository: InvoiceRepository,
    @inject(InvoiceEmailRepository) private invoiceEmailRepository: InvoiceEmailRepository,
    @inject(InvoiceSettingsRepository) private invoiceSettingsRepository: InvoiceSettingsRepository,
    @inject(EventInvoiceRepository) private eventInvoices: EventInvoiceRepository
  ) {}

  async getAllInvoicesPaginated(pagination: InvoiceListInput) {
    return await this.invoiceRepository.getAllPaginated(pagination)
  }

  async getInvoiceById(id: number) {
    return await this.invoiceRepository.getById(id)
  }

  async getInvoicePrintData(id: number) {
    return await this.invoiceRepository.getByIdWithSnapshots(id)
  }

  async getInvoicesByDealMemoId(dealMemoId: number) {
    return await this.invoiceRepository.getByDealMemoId(dealMemoId)
  }

  async listInvoicesByCompany(companyId: number) {
    return await this.invoiceRepository.listByCompany(companyId)
  }

  /** How a customer paid our invoices: days late on average, and what is overdue */
  paymentBehaviour(companyId: number) {
    return paymentBehaviour(this.invoiceRepository.paymentDates(companyId), localIsoDate())
  }

  async listInvoicesByBand(bandId: number) {
    return await this.invoiceRepository.listByBand(bandId)
  }

  async listInvoicesByRecipientPerson(personId: number) {
    return await this.invoiceRepository.listByRecipientPerson(personId)
  }

  async createInvoice(input: CreateInvoiceInput) {
    if (input.status === 'cancelled') {
      throw new Error('Eine neue Rechnung kann nicht direkt storniert angelegt werden')
    }
    return await this.invoiceRepository.create(input)
  }

  async createInvoiceForDealMemo(input: CreateInvoiceForDealMemoInput) {
    return await this.createInvoice(input)
  }

  /** What of the event can be billed now, with its amounts */
  eventInvoiceOffers(eventId: number) {
    return this.eventInvoices.offers(eventId)
  }

  /** A draft over one of the offers */
  createFromEvent({ eventId, source, depositId }: CreateInvoiceFromEventInput) {
    return this.eventInvoices.create(eventId, source, depositId)
  }

  /** Edits a draft; issuing it via `status` assigns its number */
  async updateInvoice(input: UpdateInvoiceInput) {
    const existing = await this.requireInvoice(input.id)
    if (isInvoiceLocked(existing.status as InvoiceStatus)) {
      throw new Error(
        'Gestellte Rechnungen können nicht mehr bearbeitet werden – nur der Status lässt sich ändern'
      )
    }
    if (input.status) {
      this.assertStatusChange(existing.status as InvoiceStatus, input.status, 'invoice')
    }
    const updated = await this.invoiceRepository.update(input)
    // Recipient or (on issuing) number: the follow-ups' "Zu: ..." line
    scheduleFollowUpCalendarUpdate()
    return updated
  }

  /** #246: an issued invoice written in DATEV (or not), optionally with DATEV's number */
  async setCreatedInDatev(id: number, createdInDatev: boolean, invoiceNumber?: number | null) {
    return this.invoiceRepository.setCreatedInDatev(id, createdInDatev, invoiceNumber)
  }

  /**
   * Status-only change (issue, mark paid/overdue, Storno). Cancelling an
   * issued invoice also creates its Stornorechnung.
   */
  async setInvoiceStatus(id: number, status: InvoiceStatus, datevCancellationNumber?: number) {
    const existing = await this.requireInvoice(id)
    this.assertStatusChange(existing.status as InvoiceStatus, status, existing.kind as InvoiceKind)
    const updated = await this.invoiceRepository.setStatus(id, status, datevCancellationNumber)
    scheduleFollowUpCalendarUpdate()
    return updated
  }

  /** Only drafts can be deleted; issued invoices are cancelled instead */
  async deleteInvoice(id: number) {
    const existing = await this.requireInvoice(id)
    if (isInvoiceLocked(existing.status as InvoiceStatus)) {
      throw new Error('Nur Entwürfe können gelöscht werden – gestellte Rechnungen bitte stornieren')
    }
    await this.invoiceRepository.delete(id)
    scheduleFollowUpCalendarUpdate()
  }

  async getCompanyInvoiceSettings(companyId: number) {
    return await this.invoiceSettingsRepository.getCompanyInvoiceSettings(companyId)
  }

  async upsertCompanyInvoiceSettings(input: UpsertCompanyInvoiceSettingsInput) {
    return await this.invoiceSettingsRepository.upsertCompanyInvoiceSettings(input)
  }

  async setNumberingFormat(input: SetInvoiceNumberingInput) {
    return await this.invoiceSettingsRepository.setNumbering(input)
  }

  /** Overdue invoices with their payment reminders (`today`: local calendar day) */
  async listOverdueInvoices(today: string) {
    return await this.invoiceRepository.listOverdue(today)
  }

  /** Before a payment reminder is created: only for open invoices */
  assertRemindable(invoice: { kind: InvoiceKind; status: InvoiceStatus }) {
    if (!canRemind(invoice)) {
      throw new Error('Zahlungserinnerungen und Mahnungen gibt es nur für offene Rechnungen')
    }
  }

  /** Remembers that "Per E-Mail senden" created the invoice's email or a reminder */
  markInvoiceEmailed(
    id: number,
    to: string,
    kind: InvoiceEmailKind = 'invoice',
    /** C1: set only when bookingum sent the mail itself */
    sent?: { messageId?: string; mailAccountId?: string }
  ) {
    this.invoiceEmailRepository.markEmailed(id, to, kind, sent)
  }

  /**
   * I7: bookingum is about to send an invoice mail under this send key. It counts as
   * emailed only once confirmInvoiceEmail finds the send - right away or after a restart.
   */
  queueInvoiceEmail(input: {
    invoiceId: number
    kind: InvoiceEmailKind
    to: string
    mailAccountId: string
    sendKey: string
  }) {
    this.invoiceEmailRepository.addPendingEmail(input)
  }

  /** I7: the send was refused before the server took it */
  dropQueuedInvoiceEmail(sendKey: string) {
    this.invoiceEmailRepository.dropPendingEmail(sendKey)
  }

  hasQueuedInvoiceEmails(mailAccountId: string): boolean {
    return this.invoiceEmailRepository.hasPendingEmails(mailAccountId)
  }

  /** I7: the mail with this send key is out; marks its invoice once. The invoice id, or null */
  confirmInvoiceEmail(sendKey: string, mailAccountId: string, messageId: string): number | null {
    return this.invoiceEmailRepository.confirmPendingEmail(sendKey, mailAccountId, messageId)
  }

  private async requireInvoice(id: number) {
    const existing = await this.invoiceRepository.getById(id)
    if (!existing) throw new Error('Rechnung nicht gefunden')
    return existing
  }

  private assertStatusChange(from: InvoiceStatus, to: InvoiceStatus, kind: InvoiceKind) {
    if (kind === 'cancellation' && from !== to) {
      throw new Error(
        'Eine Stornorechnung bleibt, wie sie ist – ihr Status lässt sich nicht ändern'
      )
    }
    if (!canChangeInvoiceStatus(from, to, kind)) {
      throw new Error(
        `Statuswechsel von „${STATUS_LABELS[from]}“ zu „${STATUS_LABELS[to]}“ ist nicht erlaubt`
      )
    }
  }
}
