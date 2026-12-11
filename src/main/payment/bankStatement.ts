// ========================================
// Reading bank statements (Kontoauszüge)
// ========================================
// CAMT.053 (the XML statement every German bank offers) and the banks' CSV exports. Pure: the
// file's text in, one entry per booking out; storing and matching happen elsewhere.
import { parseCsv } from '../csv/csv'
import { parseShowDate } from '../import/agencyBookings'
import { normalizeKey } from '../import/normalize'

export type StatementEntry = {
  /** YYYY-MM-DD */
  bookingDate: string
  /** Signed: money in > 0, money out < 0 */
  amountCents: number
  currency: string
  counterpartyName: string
  counterpartyIban: string
  purpose: string
  /** The own account's IBAN, '' when the file does not say */
  accountIban: string
  /** The bank's own reference of the booking, '' when there is none */
  bankReference: string
}

/** The columns of a CSV export, as header indexes; -1 = not there */
export type CsvMapping = {
  date: number
  amount: number
  name: number
  iban: number
  purpose: number
  currency: number
}

const unescapeXml = (value: string): string =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')

/** Inner XML of every `<name>` element (any namespace prefix) */
function elements(xml: string, name: string): string[] {
  const pattern = new RegExp(
    `<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`,
    'g'
  )
  return [...xml.matchAll(pattern)].map((match) => match[1])
}

/** Text of the first element along a path of names, '' when missing */
function text(xml: string, ...path: string[]): string {
  let current: string | undefined = xml
  for (const name of path) {
    current = current === undefined ? undefined : elements(current, name)[0]
  }
  return current === undefined ? '' : unescapeXml(current.trim())
}

/** "1234.56" (CAMT's decimal) as cents */
function centsOf(value: string): number | null {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '0').padEnd(2, '0'))
}

/**
 * The bookings of a CAMT.053 (or CAMT.052) statement. A batch booking with several
 * transactions of their own amount gives one entry per transaction.
 */
export function parseCamt(xml: string): StatementEntry[] {
  if (!/<(?:[\w-]+:)?(?:BkToCstmrStmt|BkToCstmrAcctRpt)\b/.test(xml)) {
    throw new Error('Die Datei ist kein CAMT-Kontoauszug.')
  }
  const entries: StatementEntry[] = []
  for (const statement of [...elements(xml, 'Stmt'), ...elements(xml, 'Rpt')]) {
    const accountIban = text(statement, 'Acct', 'Id', 'IBAN')
    for (const entry of elements(statement, 'Ntry')) {
      const status = text(entry, 'Sts')
      // A booking not yet made (pending) may still change
      if (status && !/BOOK/.test(status)) continue
      const credit = text(entry, 'CdtDbtInd') === 'CRDT'
      const bookingDate = (text(entry, 'BookgDt', 'Dt') || text(entry, 'BookgDt', 'DtTm')).slice(
        0,
        10
      )
      const entryCurrency = entry.match(/<(?:[\w-]+:)?Amt\s+Ccy="([A-Z]{3})"/)?.[1] ?? 'EUR'
      const details = elements(entry, 'TxDtls')
      const parts = details.length > 1 && details.every((d) => text(d, 'Amt')) ? details : [entry]
      for (const part of parts) {
        const cents = centsOf(text(part, 'Amt'))
        if (cents === null) continue
        const party = credit ? 'Dbtr' : 'Cdtr'
        // camt.053.001.08 wraps the party in <Pty>
        const name = text(part, 'RltdPties', party, 'Nm') || text(part, 'RltdPties', party, 'Pty', 'Nm')
        entries.push({
          bookingDate,
          amountCents: credit ? cents : -cents,
          currency: part.match(/<(?:[\w-]+:)?Amt\s+Ccy="([A-Z]{3})"/)?.[1] ?? entryCurrency,
          counterpartyName: name,
          counterpartyIban: text(part, 'RltdPties', `${party}Acct`, 'Id', 'IBAN'),
          purpose: elements(part, 'Ustrd').map(unescapeXml).join(' ').replace(/\s+/g, ' ').trim(),
          accountIban,
          bankReference: text(part, 'AcctSvcrRef') || text(entry, 'AcctSvcrRef')
        })
      }
    }
  }
  return entries
}

// Header spellings of German banks' CSV exports (Sparkasse, Volksbank, ING, DKB, Commerzbank,
// Deutsche Bank, Postbank, comdirect, N26), normalized
const HEADERS: Record<Exclude<keyof CsvMapping, 'currency'>, string[]> = {
  date: ['buchungstag', 'buchungsdatum', 'buchung', 'datum', 'booking date', 'date'],
  amount: ['betrag', 'betrag eur', 'betrag €', 'umsatz', 'umsatz in eur', 'amount', 'amount eur'],
  name: [
    'beguenstigter zahlungspflichtiger',
    'name zahlungsbeteiligter',
    'zahlungsempfaenger in',
    'zahlungspflichtige r',
    'auftraggeber empfaenger',
    'auftraggeber beguenstigter',
    'empfaenger',
    'auftraggeber',
    'name',
    'payee',
    'partner name'
  ],
  iban: [
    'kontonummer iban',
    'iban zahlungsbeteiligter',
    'iban',
    'kontonummer',
    'iban auftraggeber',
    'account number',
    'partner iban'
  ],
  purpose: ['verwendungszweck', 'buchungstext verwendungszweck', 'zahlungsreferenz', 'payment reference', 'reference']
}
const CURRENCY_HEADERS = ['waehrung', 'wahrung', 'currency']

const key = (header: string): string =>
  normalizeKey(header.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue')).replace(
    /[()*/:]/g,
    ' '
  ).replace(/\s+/g, ' ').trim()

function findColumn(headers: string[], names: string[]): number {
  const keys = headers.map(key)
  for (const name of names) {
    const index = keys.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

/** The columns found by their header, or null when date or amount is missing */
export function detectCsvMapping(headers: string[]): CsvMapping | null {
  const mapping: CsvMapping = {
    date: findColumn(headers, HEADERS.date),
    amount: findColumn(headers, HEADERS.amount),
    name: findColumn(headers, HEADERS.name),
    iban: findColumn(headers, HEADERS.iban),
    purpose: findColumn(headers, HEADERS.purpose),
    currency: findColumn(headers, CURRENCY_HEADERS)
  }
  return mapping.date >= 0 && mapping.amount >= 0 ? mapping : null
}

/** "-1.234,56", "1234.56", "1.234,56 €" as cents, null when no amount */
export function parseAmountCents(raw: string): number | null {
  let value = raw.replace(/[€\s]|EUR/g, '').replace(/^\+/, '')
  const negative = /^-|-$/.test(value)
  value = value.replace(/-/g, '')
  if (!/^\d[\d.,]*$/.test(value)) return null
  const lastSeparator = Math.max(value.lastIndexOf(','), value.lastIndexOf('.'))
  const decimals = lastSeparator >= 0 && value.length - lastSeparator - 1 <= 2
  const whole = (decimals ? value.slice(0, lastSeparator) : value).replace(/[.,]/g, '')
  const fraction = decimals ? value.slice(lastSeparator + 1).padEnd(2, '0') : '00'
  const cents = Number(whole) * 100 + Number(fraction)
  return negative ? -cents : cents
}

/**
 * The header row (the first one with a date and an amount column: ING and DKB put account
 * details above it) and the records below it
 */
export function csvTable(text: string): { headers: string[]; rows: string[][] } {
  const records = parseCsv(text, ';').filter((record) => record.some((cell) => cell.trim()))
  const headerIndex = records.findIndex((record) => detectCsvMapping(record) !== null)
  const start = headerIndex >= 0 ? headerIndex : 0
  return { headers: records[start] ?? [], rows: records.slice(start + 1) }
}

/** The bookings of a CSV export; rows without a date or amount (totals, notes) are skipped */
export function parseBankCsv(text: string, mapping: CsvMapping): StatementEntry[] {
  const { rows } = csvTable(text)
  const cell = (row: string[], index: number): string => (index >= 0 ? (row[index] ?? '').trim() : '')
  const entries: StatementEntry[] = []
  for (const row of rows) {
    const bookingDate = parseShowDate(cell(row, mapping.date))
    const amountCents = parseAmountCents(cell(row, mapping.amount))
    if (!bookingDate || amountCents === null) continue
    entries.push({
      bookingDate,
      amountCents,
      currency: cell(row, mapping.currency).toUpperCase() || 'EUR',
      counterpartyName: cell(row, mapping.name),
      counterpartyIban: cell(row, mapping.iban).replace(/\s/g, '').toUpperCase(),
      purpose: cell(row, mapping.purpose).replace(/\s+/g, ' '),
      accountIban: '',
      bankReference: ''
    })
  }
  return entries
}

/**
 * A key per booking that is the same when the statement is imported again: the bank's
 * reference when there is one, else its fields plus how often the same fields came before
 * (two equal transfers on one day are two bookings)
 */
export function entryFingerprints(entries: StatementEntry[]): string[] {
  const seen = new Map<string, number>()
  return entries.map((entry) => {
    const base = entry.bankReference
      ? `ref|${entry.accountIban}|${entry.bankReference}`
      : [
          entry.accountIban,
          entry.bookingDate,
          entry.amountCents,
          entry.counterpartyIban,
          entry.counterpartyName,
          entry.purpose
        ].join('|')
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}|${count}`
  })
}
