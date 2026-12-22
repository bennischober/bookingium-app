import { inject, injectable } from 'tsyringe'
import { decodeCsv } from '../csv/csv'
import { zipEntries, zipPart } from '../import/zip'
import {
  csvTable,
  detectCsvMapping,
  entryFingerprints,
  parseBankCsv,
  parseCamt,
  parseDatevPdf,
  storedFromOtherFormat,
  type CsvMapping,
  type StatementEntry
} from '../payment/bankStatement'
import { pdfTextItems } from '../einvoice/pdfText'
import { matchBooking } from '../payment/matchPayments'
import {
  BankStatementRepository,
  type OpenItemRow,
  type TransactionRow
} from '../repositories/BankStatementRepository'
import { InvoiceService } from './InvoiceService'
import type {
  AllocateInput,
  BankTransactionListInput,
  ImportStatementResult
} from '../api/schemas/bank_statement.schema'

/** The file types a statement can come in */
export const STATEMENT_FILE_TYPES = ['xml', 'csv', 'txt', 'zip', 'pdf'] as const

/** The bookings in a statement file, or the headers of a CSV whose columns are unknown */
export async function readStatement(
  bytes: Uint8Array,
  fileName: string,
  mapping?: CsvMapping
): Promise<StatementEntry[] | { headers: string[] }> {
  const extension = fileName.toLowerCase().split('.').pop()
  if (extension === 'pdf') {
    const entries = parseDatevPdf(await pdfTextItems(bytes).catch(() => []))
    if (entries.length === 0) {
      throw new Error(
        'Im PDF wurden keine Buchungen gefunden (erwartet: „Bank Kontoumsätze“ aus DATEV).'
      )
    }
    return entries
  }
  if (extension === 'zip') {
    // Banks hand out CAMT as a zip of one XML per statement
    const zip = Buffer.from(bytes)
    const entries = zipEntries(zip)
    const xmls = [...entries.keys()].filter((name) => name.toLowerCase().endsWith('.xml')).sort()
    if (xmls.length === 0) throw new Error('Die ZIP-Datei enthält keinen CAMT-Kontoauszug.')
    return xmls.flatMap((name) =>
      parseCamt(decodeCsv(zipPart(zip, entries, name) ?? Buffer.alloc(0)))
    )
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

  /**
   * Stores the new bookings of a statement and sorts them: one paying an invoice already marked
   * paid by hand is linked to it. A PDF from DATEV lists every booking of the account, so there
   * a booking that fits no invoice or receipt is ignored (it stays under "all").
   */
  async import(
    bytes: Uint8Array,
    fileName: string,
    mapping?: CsvMapping
  ): Promise<ImportStatementResult> {
    const read = await readStatement(bytes, fileName, mapping)
    if (!Array.isArray(read)) return { kind: 'mapping', headers: read.headers }
    const fingerprints = entryFingerprints(read)
    const days = read.map((entry) => entry.bookingDate).sort()
    // The same booking from the bank's CSV, its CAMT file and DATEV's PDF is one booking
    const known = storedFromOtherFormat(
      read,
      fingerprints,
      fileName,
      days.length > 0 ? this.repository.between(days[0], days[days.length - 1]) : []
    )
    const added = this.repository.insertTransactions(
      read.flatMap((entry, index) =>
        known.has(index)
          ? []
          : {
              account_iban: entry.accountIban,
              booking_date: entry.bookingDate,
              amount_cents: entry.amountCents,
              currency: entry.currency,
              counterparty_name: entry.counterpartyName,
              counterparty_iban: entry.counterpartyIban,
              purpose: entry.purpose,
              fingerprint: fingerprints[index],
              source_file_name: fileName
            }
      )
    )
    const sorted = this.sortNew(added, fileName.toLowerCase().endsWith('.pdf'))
    return { kind: 'imported', added: added.length, skipped: read.length - added.length, ...sorted }
  }

  private sortNew(rows: TransactionRow[], ignoreUnmatched: boolean) {
    const items = this.repository.openItems(true)
    let linked = 0
    let ignored = 0
    for (const row of rows.filter((r) => r.currency === 'EUR')) {
      const { best, item } = this.bestMatch(row, items)
      if (best?.sure && item?.settled) {
        this.link(row, item)
        linked++
      } else if (ignoreUnmatched && (!item || item.settled)) {
        this.repository.setIgnored(row.id, true, true)
        ignored++
      }
    }
    return { linked, ignored }
  }

  /**
   * Looks again at the bookings the import hid: one an invoice or receipt made since fits
   * is shown again, and assigned right away when the match is sure
   */
  async recheckHidden(): Promise<void> {
    const rows = this.repository.autoIgnored().filter((row) => row.currency === 'EUR')
    if (rows.length === 0) return
    const items = this.repository.openItems(true)
    for (const row of rows) {
      const { best, item } = this.bestMatch(row, items)
      if (!best || !item || (item.settled && !best.sure)) continue
      this.repository.setIgnored(row.id, false)
      if (!best.sure) continue
      if (item.settled) {
        this.link(row, item)
        continue
      }
      const amount = Math.min(Math.abs(row.amount_cents), item.openCents)
      try {
        await this.allocate({
          transactionId: row.id,
          target: { kind: item.kind, id: item.id },
          amountCents: amount
        })
        item.openCents -= amount
      } catch {
        // Paid meanwhile: stays shown for a manual look
      }
    }
  }

  private bestMatch(row: TransactionRow, items: OpenItemRow[]) {
    const best = matchBooking(
      {
        amountCents: row.amount_cents,
        counterpartyName: row.counterparty_name,
        counterpartyIban: row.counterparty_iban,
        purpose: row.purpose
      },
      items.filter((item) => item.currency === row.currency)
    )[0]
    return { best, item: best && items.find((o) => o.kind === best.kind && o.id === best.id) }
  }

  /** Assigns a booking to an invoice already marked paid by hand (no status to change) */
  private link(row: TransactionRow, item: OpenItemRow): void {
    const amount = Math.min(Math.abs(row.amount_cents), item.openCents)
    this.repository.addAllocation({
      transaction_id: row.id,
      invoice_id: item.id,
      amount_cents: amount
    })
    item.openCents -= amount
  }

  /** A page of bookings with what they pay and, while something is open, the suggestions */
  list(input: BankTransactionListInput) {
    const result = this.repository.list(input)
    const allocations = this.repository.allocationsOf(result.items.map((row) => row.id))
    const openItems = result.items.some((row) => this.needsMatch(row))
      ? // needsMatch: only bookings in euros
        this.repository.openItems().filter((item) => item.currency === 'EUR')
      : []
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
              const item = openItems.find(
                (o) => o.kind === candidate.kind && o.id === candidate.id
              )!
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
    return this.repository
      .openItems()
      .filter((item) => item.kind === kind && item.currency === row.currency)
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
    const target = this.payment(input.target)
    if (target === null)
      throw new Error(isInvoice ? 'Rechnung nicht gefunden' : 'Beleg nicht gefunden')
    if (target.currency !== row.currency) {
      throw new Error(
        `Die Buchung ist in ${row.currency}, ${isInvoice ? 'die Rechnung' : 'der Beleg'} in ${target.currency}. ` +
          'Verschiedene Währungen lassen sich nicht zuordnen.'
      )
    }
    const open = target.openCents
    if (input.amountCents === undefined && open <= 0) {
      throw new Error(
        isInvoice ? 'Die Rechnung ist schon bezahlt.' : 'Der Beleg ist schon bezahlt.'
      )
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
        if (best?.sure)
          sure.push({ transactionId: item.row.id, target: { kind: best.kind, id: best.id } })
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

  /** What is still open of an invoice or receipt, and in which currency */
  private payment(target: AllocateInput['target']): { openCents: number; currency: string } | null {
    if (target.kind === 'invoice') {
      const invoice = this.repository.invoicePayment(target.id)
      return invoice
        ? { openCents: invoice.totalCents - invoice.paidCents, currency: invoice.currency }
        : null
    }
    const receipt = this.repository.receiptPayment(target.id)
    return receipt
      ? {
          openCents: Math.abs(receipt.amountCents ?? 0) - receipt.paidCents,
          currency: receipt.currency
        }
      : null
  }
}
