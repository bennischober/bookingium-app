import { inject, injectable } from 'tsyringe'
import { decodeCsv } from '../csv/csv'
import { zipEntries, zipPart } from '../import/zip'
import {
  csvTable,
  detectCsvMapping,
  entryFingerprints,
  parseBankCsv,
  parseCamt,
  type CsvMapping,
  type StatementEntry
} from '../payment/bankStatement'
import { matchBooking } from '../payment/matchPayments'
import { BankStatementRepository, type TransactionRow } from '../repositories/BankStatementRepository'
import { InvoiceService } from './InvoiceService'
import type {
  AllocateInput,
  BankTransactionListInput,
  ImportStatementResult
} from '../api/schemas/bank_statement.schema'

/** The file types a statement can come in */
export const STATEMENT_FILE_TYPES = ['xml', 'csv', 'txt', 'zip'] as const

/** The bookings in a statement file, or the headers of a CSV whose columns are unknown */
export function readStatement(
  bytes: Uint8Array,
  fileName: string,
  mapping?: CsvMapping
): StatementEntry[] | { headers: string[] } {
  const extension = fileName.toLowerCase().split('.').pop()
  if (extension === 'zip') {
    // Banks hand out CAMT as a zip of one XML per statement
    const zip = Buffer.from(bytes)
    const entries = zipEntries(zip)
    const xmls = [...entries.keys()].filter((name) => name.toLowerCase().endsWith('.xml')).sort()
    if (xmls.length === 0) throw new Error('Die ZIP-Datei enthält keinen CAMT-Kontoauszug.')
    return xmls.flatMap((name) => parseCamt(decodeCsv(zipPart(zip, entries, name) ?? Buffer.alloc(0))))
  }
  const text = decodeCsv(bytes)
  if (extension === 'xml' || text.trimStart().startsWith('<')) return parseCamt(text)
  const columns = mapping ?? detectCsvMapping(csvTable(text).headers)
  if (!columns) return { headers: csvTable(text).headers }
  const entries = parseBankCsv(text, columns)
  if (entries.length === 0) throw new Error('In der Datei wurden keine Buchungen gefunden.')
  return entries
}

@injectable()
export class BankStatementService {
  constructor(
    @inject(BankStatementRepository) private readonly repository: BankStatementRepository,
    @inject(InvoiceService) private readonly invoices: InvoiceService
  ) {}

  import(bytes: Uint8Array, fileName: string, mapping?: CsvMapping): ImportStatementResult {
    const read = readStatement(bytes, fileName, mapping)
    if (!Array.isArray(read)) return { kind: 'mapping', headers: read.headers }
    const fingerprints = entryFingerprints(read)
    const added = this.repository.insertTransactions(
      read.map((entry, index) => ({
        account_iban: entry.accountIban,
        booking_date: entry.bookingDate,
        amount_cents: entry.amountCents,
        currency: entry.currency,
        counterparty_name: entry.counterpartyName,
        counterparty_iban: entry.counterpartyIban,
        purpose: entry.purpose,
        fingerprint: fingerprints[index],
        source_file_name: fileName
      }))
    )
    return { kind: 'imported', added, skipped: read.length - added }
  }

  /** A page of bookings with what they pay and, while something is open, the suggestions */
  list(input: BankTransactionListInput) {
    const result = this.repository.list(input)
    const allocations = this.repository.allocationsOf(result.items.map((row) => row.id))
    const openItems = result.items.some((row) => this.needsMatch(row)) ? this.repository.openItems() : []
    const items = result.items.map((row) => {
      const suggestions = this.needsMatch(row)
        ? matchBooking(
            {
              amountCents: row.amount_cents,
              counterpartyName: row.counterparty_name,
              counterpartyIban: row.counterparty_iban,
              purpose: row.purpose
            },
            openItems
          )
            .slice(0, 5)
            .map((candidate) => {
              const item = openItems.find((o) => o.kind === candidate.kind && o.id === candidate.id)!
              return { ...item, sure: candidate.sure }
            })
        : []
      return {
        row,
        allocations: allocations.filter((a) => a.transactionId === row.id),
        suggestions
      }
    })
    return { ...result, items }
  }

  /** Open items for a manual assignment of a booking (money in: invoices, out: receipts) */
  openItemsFor(transactionId: number) {
    const row = this.repository.getById(transactionId)
    if (!row) return []
    const kind = row.amount_cents > 0 ? 'invoice' : 'receipt'
    return this.repository.openItems().filter((item) => item.kind === kind)
  }

  setIgnored(id: number, ignored: boolean): void {
    this.repository.setIgnored(id, ignored)
  }

  /**
   * Assigns (part of) a booking to an invoice or receipt. An invoice paid in full is marked
   * paid, with its Verlauf entry.
   */
  async allocate(input: AllocateInput): Promise<void> {
    const row = this.repository.getById(input.transactionId)
    if (!row) throw new Error('Buchung nicht gefunden')
    const rest = Math.abs(row.amount_cents) - row.assignedCents
    const isInvoice = input.target.kind === 'invoice'
    if (isInvoice !== row.amount_cents > 0) {
      throw new Error(
        isInvoice
          ? 'Eine Abbuchung kann keine Rechnung bezahlen.'
          : 'Ein Zahlungseingang kann keinen Beleg bezahlen.'
      )
    }
    const open = this.openCents(input.target)
    if (open === null) throw new Error(isInvoice ? 'Rechnung nicht gefunden' : 'Beleg nicht gefunden')
    if (input.amountCents === undefined && open <= 0) {
      throw new Error(isInvoice ? 'Die Rechnung ist schon bezahlt.' : 'Der Beleg ist schon bezahlt.')
    }
    const amount = input.amountCents ?? Math.min(rest, open)
    if (amount <= 0 || amount > rest) {
      throw new Error('Der Betrag ist höher als der noch nicht zugeordnete Teil der Buchung.')
    }
    this.repository.addAllocation({
      transaction_id: row.id,
      invoice_id: isInvoice ? input.target.id : null,
      receipt_id: isInvoice ? null : input.target.id,
      amount_cents: amount
    })
    if (!isInvoice) return
    const invoice = this.repository.invoicePayment(input.target.id)
    if (
      invoice?.kind === 'invoice' &&
      invoice.paidCents >= invoice.totalCents &&
      (invoice.status === 'issued' || invoice.status === 'overdue')
    ) {
      await this.invoices.setInvoiceStatus(input.target.id, 'paid')
    }
  }

  async removeAllocation(id: number): Promise<void> {
    const allocation = this.repository.getAllocation(id)
    if (!allocation) return
    this.repository.deleteAllocation(id)
    if (allocation.invoice_id === null) return
    // Paid by bookings and now short of the total: open again
    const invoice = this.repository.invoicePayment(allocation.invoice_id)
    if (invoice?.status === 'paid' && invoice.paidCents < invoice.totalCents) {
      await this.invoices.setInvoiceStatus(allocation.invoice_id, 'issued')
    }
  }

  /** Takes every sure suggestion of the open bookings; returns how many were assigned */
  async acceptSure(): Promise<number> {
    const sure: AllocateInput[] = []
    for (let page = 1; ; page++) {
      const result = this.list({ filter: 'open', page, pageSize: 100 })
      for (const item of result.items) {
        const best = item.suggestions[0]
        if (best?.sure) sure.push({ transactionId: item.row.id, target: { kind: best.kind, id: best.id } })
      }
      if (page * result.pageSize >= result.total) break
    }
    let count = 0
    for (const input of sure) {
      try {
        await this.allocate(input)
        count++
      } catch {
        // Paid meanwhile by an earlier booking of this run: left for a manual look
      }
    }
    return count
  }

  private needsMatch(row: TransactionRow): boolean {
    return !row.ignored && row.currency === 'EUR' && row.assignedCents < Math.abs(row.amount_cents)
  }

  private openCents(target: AllocateInput['target']): number | null {
    if (target.kind === 'invoice') {
      const invoice = this.repository.invoicePayment(target.id)
      return invoice ? invoice.totalCents - invoice.paidCents : null
    }
    const receipt = this.repository.receiptPayment(target.id)
    return receipt ? Math.abs(receipt.amountCents ?? 0) - receipt.paidCents : null
  }
}
