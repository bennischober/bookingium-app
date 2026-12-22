import { ipcMain } from 'electron'
import { randomUUID } from 'crypto'
import { basename } from 'path'
import { container } from 'tsyringe'
import { InvoiceMapper } from '../api/mappers/invoice.mapper'
import type { FollowUpRecord } from '../api/schemas/followUp.schema'
import type { InvoiceEmailKind } from '../api/schemas/invoice.schema'
import type { EmailTemplate, EmailTemplateKind } from '../api/schemas/settings.schema'
import { createAppWindow } from '../app/windows'
import type { ComposeDraft, ComposeResult } from '../mail/composeWindow'
import {
  concertContractEmailData,
  contractEmail,
  managementContractEmailData,
  type ContractDocument,
  type ContractEmailData
} from '../mail/contractEmail'
import { daysheetMail } from '../mail/daysheetMail'
import { datevMail, datevRefusal, sendDatevMail } from '../mail/datevSend'
import { DATEV_CATEGORY_LABELS, DatevCategory } from '../api/schemas/datev.schema'
import { saveEmailPdf } from '../mail/emailPdf'
import { invoiceEmail, nextDunningLevel, type Lang } from '../mail/invoiceEmail'
import { invoiceComposes, type DocumentCompose } from '../mail/invoiceSend'
import { mailClient } from '../mailclient/MailClientService'
import { DaysheetRepository } from '../repositories/DaysheetRepository'
import { DatevService } from '../services/DatevService'
import { AccessService } from '../services/AccessService'
import { ContractService } from '../services/ContractService'
import { DealMemoService } from '../services/DealMemoService'
import { localIsoDate } from '../services/OpenItemsService'
import { InvoiceService } from '../services/InvoiceService'
import { MailTemplateService } from '../services/MailTemplateService'
import { ManagementContractService } from '../services/ManagementContractService'
import { SettingsService } from '../services/SettingsService'
import { failure } from './handlerUtils'
import { documentSender } from '../mail/documentSender'
import { documentPdf } from './print'

/**
 * "Per E-Mail senden" of the print pages: the window's PDF and a mail from the template,
 * opened in bookingum's compose window on the sending account (#136: the only way
 * invoices, reminders and contracts go out)
 */

/**
 * C1: opens bookingum's own editor for a prepared draft and resolves with what the
 * user did. Only this path knows whether the mail was really sent, so an invoice is
 * marked as emailed after a successful send - not when a window opens.
 *
 * I7 (MR-21): the window gets an opaque token, never the PDF's path. It sends through
 * mail.sendInvoice, where main attaches the PDF registered under that token; the token
 * is gone when the window closes. Not an IPC channel: only invoice:email and
 * contract:email (#120) open it.
 */
export function openComposeWindow(input: {
  draft: ComposeDraft
  compose: DocumentCompose
  /** #121: where a "Wiedervorlage ohne Antwort" of this mail is filed */
  record: FollowUpRecord
}): Promise<ComposeResult> {
  const token = invoiceComposes.register(input.compose)
  const search = new URLSearchParams({
    account: input.compose.accountId,
    mode: 'compose',
    token,
    // base64 of the UTF-8 JSON: the JSON has characters that would break the URL fragment
    draft: Buffer.from(JSON.stringify(input.draft), 'utf8').toString('base64'),
    // the name only, for the attachment chip - the window never learns the path
    attachment: 'fileName' in input.compose ? input.compose.fileName : '',
    record: `${input.record.type}:${input.record.id}`
  })
  return new Promise<ComposeResult>((resolve) => {
    const window = createAppWindow(
      { width: 900, height: 760, minWidth: 520, minHeight: 460 },
      `/mail/window?${search}`
    )
    // A window closed without a confirmed send means the user did not send
    window.on('closed', () => resolve(invoiceComposes.release(token)))
  })
}

/** How long a hidden print page may take to render */
const PRINT_READY_MS = 20_000

/** #136: the fixed text of Einstellungen › E-Mail › E-Mail-Vorlagen, edited or default */
function mailTemplateText(kind: EmailTemplateKind, lang: 'de' | 'en'): EmailTemplate {
  return container.resolve(MailTemplateService).documentTemplate(kind, lang)
}

/**
 * Mails the invoice's PDF, printed from `wc` (its print page), to the issuing company's DATEV
 * Upload Mail address of the category
 */
async function handToDatev(
  wc: Electron.WebContents,
  invoiceId: number,
  fileName: string,
  category: DatevCategory
) {
  try {
    // #262: DATEV is company-internal, closed in staff access
    if (!container.resolve(AccessService).isAdmin()) {
      return {
        success: false,
        error: 'Die DATEV-Übergabe ist im Mitarbeiterzugang gesperrt.'
      }
    }
    if (!DatevCategory.safeParse(category).success) {
      return { success: false, error: 'Unbekannte DATEV-Belegkategorie' }
    }
    const entity = await container.resolve(InvoiceService).getInvoicePrintData(invoiceId)
    if (!entity) return { success: false, error: 'Rechnung nicht gefunden' }
    const data = InvoiceMapper.toPrintDto(
      entity,
      entity.issuerSnapshot ?? null,
      entity.recipientSnapshot ?? null
    )
    const refusal = datevRefusal(data.invoice)
    if (refusal) return { success: false, error: refusal }
    const datev = container.resolve(DatevService)
    const to = await datev.uploadEmailOf(data.invoice.companyId, category)
    if (!to) {
      return {
        success: false,
        error: `Für ${data.invoice.companyName} ist keine DATEV-Adresse für „${DATEV_CATEGORY_LABELS[category]}“ hinterlegt.`,
        setup: 'datev' as const
      }
    }
    const sender = documentSender(container.resolve(SettingsService).get())
    if ('error' in sender) return { success: false, ...sender }
    const name = fileName.replace(/\.pdf$/i, '')
    const { pdf, eInvoice } = await documentPdf(wc, name, invoiceId)
    const sent = await sendDatevMail(
      {
        ledger: datev,
        send: (mail, accountId) =>
          mailClient.call('sendMail', [mail, null, accountId]) as Promise<{
            messageId: string
          }>
      },
      {
        invoiceId,
        category,
        accountId: sender.account.id,
        mail: datevMail({ data, to, fileName: `${name}.pdf`, pdf, sendKey: randomUUID() })
      }
    )
    return { success: true, to, category, messageId: sent.messageId, eInvoice }
  } catch (error) {
    console.error('Error handing an invoice to DATEV:', error)
    return failure(error)
  }
}

/** Polls until the hidden print page has rendered; its file name, or an error after a while */
async function printPageReady(wc: Electron.WebContents): Promise<string> {
  const deadline = Date.now() + PRINT_READY_MS
  while (Date.now() < deadline) {
    const name = await wc
      .executeJavaScript('document.body?.dataset.printFile ?? ""', true)
      .catch(() => '')
    if (typeof name === 'string' && name) return name
    if (
      await wc
        .executeJavaScript('Boolean(document.body?.dataset.printMissing)', true)
        .catch(() => false)
    )
      throw new Error('Rechnung nicht gefunden')
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error('Die Rechnung ließ sich nicht für DATEV aufbereiten')
}

export function registerDocumentMailIpc(): void {
  /**
   * Writes the invoice PDF (with e-invoice) and opens the compose window with the mail from
   * the template, the PDF attached. The invoice is marked as emailed by the send itself
   * (mail.sendInvoice), or later, when an unclear send is confirmed - not here, where only
   * the window's end is known. `kind` reminder or dunning sends a Zahlungserinnerung or
   * Mahnung about an open invoice instead.
   */
  ipcMain.handle(
    'invoice:email',
    async (
      event,
      {
        invoiceId,
        fileName,
        lang,
        kind = 'invoice'
      }: { invoiceId: number; fileName: string; lang: Lang; kind?: InvoiceEmailKind }
    ) => {
      try {
        const invoiceService = container.resolve(InvoiceService)
        const entity = await invoiceService.getInvoicePrintData(invoiceId)
        if (!entity) return { success: false, error: 'Rechnung nicht gefunden' }
        const data = InvoiceMapper.toPrintDto(
          entity,
          entity.issuerSnapshot ?? null,
          entity.recipientSnapshot ?? null
        )
        if (kind !== 'invoice') invoiceService.assertRemindable(data.invoice)
        const settings = container.resolve(SettingsService).get()
        const sender = documentSender(settings)
        if ('error' in sender) return { success: false, ...sender }
        const dunning =
          kind === 'dunning'
            ? {
                level: nextDunningLevel(data.invoice.emails),
                fee: settings.dunningFee,
                interestRate: settings.dunningInterestRate
              }
            : null
        const draft = invoiceEmail(data, lang, mailTemplateText(kind, lang), new Date(), dunning)
        const name = fileName.replace(/\.pdf$/i, '')
        const { pdf, eInvoice } = await documentPdf(event.sender, name, invoiceId)
        const pdfPath = await saveEmailPdf({ pdf, fileName: name })
        const composed = await openComposeWindow({
          draft,
          compose: {
            invoiceId,
            kind,
            accountId: sender.account.id,
            pdfPath,
            fileName: basename(pdfPath)
          },
          record: { type: 'invoice', id: invoiceId }
        })
        return { success: true, sent: composed.sent, eInvoice }
      } catch (error) {
        console.error('Error creating invoice email:', error)
        return failure(error)
      }
    }
  )

  /**
   * "An DATEV übergeben" of the invoice print page: the window's PDF (with e-invoice) mailed to
   * the DATEV Upload Mail address of the issuing company, from the invoice sending account.
   * No compose window - DATEV reads the attachment, not the letter (mail/datevSend.ts).
   */
  ipcMain.handle(
    'invoice:datev',
    (
      event,
      {
        invoiceId,
        fileName,
        category = 'outgoing'
      }: { invoiceId: number; fileName: string; category?: DatevCategory }
    ) => handToDatev(event.sender, invoiceId, fileName, category)
  )

  /**
   * "An DATEV übergeben" of the invoice list: the invoice's print page is rendered in a hidden
   * window and handed over from there, the same PDF (and e-invoice) as from the print page
   */
  ipcMain.handle(
    'invoice:datevInBackground',
    async (
      _event,
      { invoiceId, category = 'outgoing' }: { invoiceId: number; category?: DatevCategory }
    ) => {
      if (!Number.isInteger(invoiceId) || invoiceId <= 0)
        return { success: false, error: 'Rechnung nicht gefunden' }
      const window = createAppWindow(
        { width: 1000, height: 1400 },
        `/invoices/${invoiceId}/print`,
        undefined,
        true
      )
      try {
        const fileName = await printPageReady(window.webContents)
        return await handToDatev(window.webContents, invoiceId, fileName, category)
      } catch (error) {
        console.error('Error handing an invoice to DATEV from the list:', error)
        return failure(error)
      } finally {
        window.destroy()
      }
    }
  )

  /**
   * #120: a contract print page's mail, from the "Vertrag" template, opened in the compose
   * window like an invoice's. The recipient comes from the stored contract, not the renderer.
   * The contract has no email history; a sent concert contract only sets its event's
   * contract_sent_at (#201).
   */
  ipcMain.handle(
    'contract:email',
    async (
      event,
      {
        contract,
        id,
        fileName,
        lang
      }: { contract: ContractDocument; id: number; fileName: string; lang: Lang }
    ) => {
      try {
        const language: Lang = lang === 'en' ? 'en' : 'de'
        let data: ContractEmailData | null = null
        // #121: a concert contract's follow-up is on its event, a management contract's on the band
        let record: FollowUpRecord | null = null
        if (contract === 'management') {
          const print = await container.resolve(ManagementContractService).getPrintData(id)
          data = print ? managementContractEmailData(print) : null
          record = print ? { type: 'band', id: print.band.id } : null
        } else if (contract === 'concert') {
          const print = await container.resolve(ContractService).getContractData(id)
          data = print ? concertContractEmailData(print) : null
          record = { type: 'event', id }
        }
        if (!data || !record) return { success: false, error: 'Vertrag nicht gefunden' }
        const sender = documentSender(container.resolve(SettingsService).get())
        if ('error' in sender) return { success: false, ...sender }
        const draft = contractEmail(data, language, mailTemplateText('contract', language))
        const name = fileName.replace(/\.pdf$/i, '')
        const { pdf } = await documentPdf(event.sender, name)
        const pdfPath = await saveEmailPdf({ pdf, fileName: name, fallbackName: 'Vertrag' })
        const composed = await openComposeWindow({
          draft,
          compose: {
            contract: data.document,
            accountId: sender.account.id,
            pdfPath,
            fileName: basename(pdfPath)
          },
          record
        })
        // #201: a concert contract that really went out waits to come back signed
        if (composed.sent && contract === 'concert') {
          await container
            .resolve(DealMemoService)
            .updateDealMemo({ id, contractSentAt: localIsoDate() })
        }
        return { success: true, sent: composed.sent }
      } catch (error) {
        console.error('Error creating contract email:', error)
        return failure(error)
      }
    }
  )

  /** "An die Band mailen" of the day sheet: its PDF to the band members, nothing recorded */
  ipcMain.handle(
    'daysheet:email',
    async (
      event,
      { eventId, fileName, lang }: { eventId: number; fileName: string; lang: Lang }
    ) => {
      try {
        const repository = container.resolve(DaysheetRepository)
        const data = repository.get(eventId)
        if (!data) return { success: false, error: 'Event nicht gefunden' }
        const sender = documentSender(container.resolve(SettingsService).get())
        if ('error' in sender) return { success: false, ...sender }
        const name = fileName.replace(/\.pdf$/i, '')
        const { pdf } = await documentPdf(event.sender, name)
        const pdfPath = await saveEmailPdf({ pdf, fileName: name, fallbackName: 'Tagesblatt' })
        const composed = await openComposeWindow({
          draft: daysheetMail(data, repository.bandEmails(eventId), lang === 'en' ? 'en' : 'de'),
          compose: {
            daysheetEventId: eventId,
            accountId: sender.account.id,
            pdfPath,
            fileName: basename(pdfPath)
          },
          record: { type: 'event', id: eventId }
        })
        return { success: true, sent: composed.sent }
      } catch (error) {
        console.error('Error creating day sheet email:', error)
        return failure(error)
      }
    }
  )
}
