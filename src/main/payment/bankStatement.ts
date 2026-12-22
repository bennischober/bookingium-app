// ========================================
// Reading bank statements (Kontoauszüge)
// ========================================
// CAMT.053 (the XML statement every German bank offers), the banks' CSV exports and DATEV's
// PDF of bank bookings. Pure: the file's text in, one entry per booking out; storing and
// matching happen elsewhere.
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
        const name =
          text(part, 'RltdPties', party, 'Nm') || text(part, 'RltdPties', party, 'Pty', 'Nm')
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
  purpose: [
    'verwendungszweck',
    'buchungstext verwendungszweck',
    'zahlungsreferenz',
    'payment reference',
    'reference'
  ]
}
const CURRENCY_HEADERS = ['waehrung', 'wahrung', 'currency']

const key = (header: string): string =>
  normalizeKey(header.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue'))
    .replace(/[()*/:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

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
  const cell = (row: string[], index: number): string =>
    index >= 0 ? (row[index] ?? '').trim() : ''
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

// The "Bank Kontoumsätze" PDF of DATEV Unternehmen online: one row per booking, cells over
// several lines. A row starts where a booking date and a value date stand side by side.
const DATE = /^(\d{2})\.(\d{2})\.(\d{4})$/
const MONEY = /^-?\d{1,3}(?:\.\d{3})*,\d{2}$/
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/

type PdfItem = { x: number; y: number; str: string }

/** A cell's lines as one text; a word broken at a hyphen ("Musik-" "Produktions") is joined */
const cellText = (lines: string[]): string =>
  lines.reduce((text, line) => (/\p{L}-$/u.test(text) ? text + line : `${text} ${line}`).trim(), '')

/** The German IBAN of a Bankleitzahl and account number */
export function germanIban(blz: string, account: string): string {
  const bban = blz + account.padStart(10, '0')
  // 'DE00' moved to the end, D=13 E=14
  const rest = [...`${bban}131400`].reduce((mod, digit) => (mod * 10 + Number(digit)) % 97, 0)
  return `DE${String(98 - rest).padStart(2, '0')}${bban}`
}

/** The bookings of a DATEV "Bank Kontoumsätze" PDF, given as the text pieces of each page */
export function parseDatevPdf(pages: PdfItem[][]): StatementEntry[] {
  const all = pages.flat()
  const account = all
    .map((item) => item.str.match(/BLZ:\s*(\d{8})\s*-\s*Konto-Nr\.:\s*(\d+)/))
    .find(Boolean)
  const accountIban = account ? germanIban(account[1], account[2]) : ''
  const entries: StatementEntry[] = []
  for (const items of pages) {
    const sameLine = (a: PdfItem, b: PdfItem): boolean => Math.abs(a.y - b.y) < 2
    const starts = items
      .filter((item) => DATE.test(item.str))
      .filter((item) =>
        items.some((o) => o !== item && o.x > item.x && DATE.test(o.str) && sameLine(o, item))
      )
      .filter((item) => !items.some((o) => o.x < item.x && DATE.test(o.str) && sameLine(o, item)))
      .sort((a, b) => a.y - b.y)
    const footer = Math.min(
      ...items.filter((i) => /^Seite \d+ von \d+$/.test(i.str)).map((i) => i.y - 2),
      Infinity
    )
    starts.forEach((start, index) => {
      const end = Math.min(starts[index + 1]?.y ?? Infinity, footer)
      const inRow = items.filter(
        (item) => item.y >= start.y - 2 && item.y < end - 2 && item.x >= start.x - 2
      )
      // Cells: the pieces sharing a left edge, left to right, each top to bottom
      const cells: string[][] = []
      const edges: number[] = []
      for (const item of [...inRow].sort((a, b) => a.x - b.x || a.y - b.y)) {
        const at = edges.findIndex((x) => Math.abs(x - item.x) < 3)
        if (at >= 0) cells[at].push(item.str)
        else {
          edges.push(item.x)
          cells.push([item.str])
        }
      }
      const date = cells[0]?.[0].match(DATE)
      const amountAt = cells.findLastIndex((cell) => cell.length === 1 && MONEY.test(cell[0]))
      if (!date || amountAt < 2) return
      const middle = cells.slice(2, amountAt)
      const bankAt = middle.findIndex((cell) => cell.some((line) => IBAN.test(line)))
      const names =
        bankAt >= 0 ? middle.slice(0, bankAt) : middle.length > 1 ? middle.slice(0, 1) : []
      const purposes = bankAt >= 0 ? middle.slice(bankAt + 1) : middle.slice(names.length)
      entries.push({
        bookingDate: `${date[3]}-${date[2]}-${date[1]}`,
        amountCents: parseAmountCents(cells[amountAt][0]) ?? 0,
        currency: 'EUR',
        counterpartyName: names.map(cellText).join(' '),
        counterpartyIban: bankAt >= 0 ? (middle[bankAt].find((line) => IBAN.test(line)) ?? '') : '',
        purpose: purposes.map(cellText).join(' '),
        accountIban,
        bankReference: ''
      })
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

type StoredBooking = {
  booking_date: string
  amount_cents: number
  currency: string
  account_iban: string
  counterparty_iban: string
  purpose: string
  fingerprint: string
  source_file_name: string
}

type StatementFormat = 'camt' | 'pdf' | 'csv'

function formatOf(fileName: string): StatementFormat {
  const extension = fileName.toLowerCase().split('.').pop()
  if (extension === 'xml' || extension === 'zip') return 'camt'
  return extension === 'pdf' ? 'pdf' : 'csv'
}

const compact = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
/** Two IBANs do not contradict each other: one is missing or they are the same */
const ibansFit = (a: string, b: string): boolean =>
  !a || !b || a.replace(/\s/g, '').toUpperCase() === b.replace(/\s/g, '').toUpperCase()

/**
 * The entries (by index) already stored from a file of another format. Their fingerprints
 * differ, since a CSV names no own account and a CAMT file has the bank's reference. Same day,
 * amount and purpose, and no IBAN against it; each stored booking stands for one entry, so two
 * equal transfers stay two. Purposes the formats word differently are not recognized: a booking
 * shown twice can be ignored, a dropped one would be lost.
 */
export function storedFromOtherFormat(
  entries: StatementEntry[],
  fingerprints: string[],
  fileName: string,
  stored: StoredBooking[]
): Set<number> {
  const format = formatOf(fileName)
  const own = new Set(stored.map((row) => row.fingerprint))
  const free = stored.filter((row) => formatOf(row.source_file_name) !== format)
  const known = new Set<number>()
  entries.forEach((entry, index) => {
    if (own.has(fingerprints[index])) return
    const purpose = compact(entry.purpose)
    const at = free.findIndex(
      (row) =>
        row.booking_date === entry.bookingDate &&
        row.amount_cents === entry.amountCents &&
        row.currency === entry.currency &&
        purpose !== '' &&
        compact(row.purpose) === purpose &&
        ibansFit(row.account_iban, entry.accountIban) &&
        ibansFit(row.counterparty_iban, entry.counterpartyIban)
    )
    if (at < 0) return
    free.splice(at, 1)
    known.add(index)
  })
  return known
}
