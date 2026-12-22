// The email an invoice is sent with, or a payment reminder about it:
// recipient from the frozen recipient data, subject and text from the
// template in the settings (per kind and template language) with the
// invoice's values filled into the {Platzhalter}.
//
// Pure (no Node or Electron APIs) so it can be unit tested.
import type { InvoicePrintDto } from '../api/schemas/invoice.schema'
import type { EmailTemplate } from '../api/schemas/settings.schema'
import type { ComposeDraft } from './composeWindow'
import { formatMoney as formatAmount } from '../invoice/money'
import { roundMoney } from '../einvoice/amounts'

export type Lang = 'de' | 'en'

/** The placeholders a template can use, in the order the settings list them */
export const INVOICE_EMAIL_PLACEHOLDERS = [
  'Dokument',
  'Rechnungsnummer',
  'Rechnungsdatum',
  'Fällig',
  'Betrag',
  'Band',
  'Empfänger',
  'Absender',
  'Frist',
  // Mahnung: which one it is (1, 2, …) and the sentence with fee, interest and total ('' for none)
  'Mahnstufe',
  'Mahnkosten'
] as const

/** What a Mahnung adds: its number among the Mahnungen, the fee and the interest rate */
export interface DunningTerms {
  level: number
  fee: number
  interestRate: number
}

/** Whole days from `dueDate` (YYYY-MM-DD) to the local day of `now`, never negative */
export function daysOverdue(dueDate: string | null, now: Date): number {
  if (!dueDate) return 0
  const [y, m, d] = dueDate.split('-').map(Number)
  const due = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((today - due) / 86_400_000))
}

/** Default interest on `amount` for `days` at `rate` % a year (act/365), rounded to cents */
export function defaultInterest(amount: number, rate: number, days: number): number {
  return Math.round(((amount * rate) / 100) * (days / 365) * 100) / 100
}

// {Frist}: the payment deadline a reminder sets, this many days from its creation
export const REMINDER_DEADLINE_DAYS = 7
export type InvoiceEmailPlaceholder = (typeof INVOICE_EMAIL_PLACEHOLDERS)[number]

/** "YYYY-MM-DD" -> "DD.MM.YYYY" (both languages, like the invoice) */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const [year, month, day] = iso.split('-')
  return year && month && day ? `${day}.${month}.${year}` : iso
}

/** The local calendar day `days` after `date`, as DD.MM.YYYY */
function localDatePlus(date: Date, days: number): string {
  const later = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(later.getDate())}.${pad(later.getMonth() + 1)}.${later.getFullYear()}`
}

function formatMoney(value: number, currency: string, lang: Lang): string {
  return formatAmount(value, currency, lang === 'en' ? 'en-GB' : 'de-DE')
}

/** The recipient's address: the invoice contact's, else the general one */
export function recipientEmailOf(data: InvoicePrintDto): string {
  const recipient = data.recipient
  return (recipient?.contactEmail || recipient?.email || '').trim()
}

/** What is still to be paid: the total less the payments assigned from bank statements */
function openAmount(invoice: InvoicePrintDto['invoice']): number {
  return Math.max(0, roundMoney(invoice.totalGrossAmount - (invoice.paidAmount ?? 0)))
}

/** The Mahnung's sentence on fee, interest and the total now owed; '' when it adds nothing */
function dunningCosts(data: InvoicePrintDto, lang: Lang, now: Date, terms: DunningTerms): string {
  const { invoice } = data
  const days = daysOverdue(invoice.dueDate, now)
  // shortcut: interest on what is open now for the whole time, not on the larger sum before a
  // partial payment (never too much); needs the payment dates to be exact
  const open = openAmount(invoice)
  const interest = defaultInterest(open, terms.interestRate, days)
  if (terms.fee <= 0 && interest <= 0) return ''
  const money = (value: number) => formatMoney(value, invoice.currency, lang)
  const rate = terms.interestRate.toLocaleString(lang === 'en' ? 'en-GB' : 'de-DE')
  const parts =
    lang === 'en'
      ? [
          terms.fee > 0 ? `a dunning fee of ${money(terms.fee)}` : '',
          interest > 0
            ? `default interest of ${money(interest)} (${rate} % p.a. for ${days} days)`
            : ''
        ]
      : [
          terms.fee > 0 ? `eine Mahngebühr von ${money(terms.fee)}` : '',
          interest > 0
            ? `Verzugszinsen von ${money(interest)} (${rate} % p. a. für ${days} Tage)`
            : ''
        ]
  const what = parts.filter(Boolean).join(lang === 'en' ? ' and ' : ' und ')
  const total = money(open + terms.fee + interest)
  return lang === 'en'
    ? `In addition, we charge ${what}, bringing the total now due to ${total}.`
    : `Hinzu kommen ${what}. Damit sind jetzt insgesamt ${total} fällig.`
}

export function invoiceEmailValues(
  data: InvoicePrintDto,
  lang: Lang,
  now: Date = new Date(),
  dunning: DunningTerms | null = null
): Record<InvoiceEmailPlaceholder, string> {
  const { invoice, issuer, recipient } = data
  const cancellation = invoice.kind === 'cancellation'
  const money = (value: number) => formatMoney(value, invoice.currency, lang)
  const open = openAmount(invoice)
  const total = money(invoice.totalGrossAmount)
  // A partly paid invoice says so wherever the amount stands, also in templates the user wrote
  const amount =
    (invoice.paidAmount ?? 0) > 0 && open > 0
      ? lang === 'en'
        ? `${total} (${money(open)} still open)`
        : `${total} (davon noch offen: ${money(open)})`
      : total
  return {
    Dokument:
      lang === 'en'
        ? cancellation
          ? 'Credit note'
          : 'Invoice'
        : cancellation
          ? 'Stornorechnung'
          : 'Rechnung',
    Rechnungsnummer: invoice.invoiceNumber === null ? '' : String(invoice.invoiceNumber),
    Rechnungsdatum: formatDate(invoice.issueDate),
    Fällig: formatDate(invoice.dueDate),
    Betrag: amount,
    Band: data.managementShare?.bandName || data.bandName || '',
    Empfänger: recipient?.legalName || invoice.recipientName,
    Absender: issuer?.contactName || issuer?.legalName || invoice.companyName,
    Frist: localDatePlus(now, REMINDER_DEADLINE_DAYS),
    Mahnstufe: String(dunning?.level ?? 1),
    Mahnkosten: dunning ? dunningCosts(data, lang, now, dunning) : ''
  }
}

/** The Mahnung's number: one more than the Mahnungen sent about the invoice so far */
export function nextDunningLevel(emails: Array<{ kind: string }>): number {
  return emails.filter((email) => email.kind === 'dunning').length + 1
}

/** Fills {Platzhalter}; unknown ones stay as typed */
export function fillPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{([^{}]+)\}/g, (match, name: string) => values[name.trim()] ?? match)
}

/** Drops the separators an empty value leaves behind ("Rechnung 12 – " -> "Rechnung 12") */
export function tidySubject(subject: string): string {
  return subject
    .replace(/\s+/g, ' ')
    .replace(/( [–-])+( [–-])/g, '$2')
    .replace(/^[\s–-]+|[\s–,:-]+$/g, '')
}

export function invoiceEmail(
  data: InvoicePrintDto,
  lang: Lang,
  template: EmailTemplate,
  now: Date = new Date(),
  dunning: DunningTerms | null = null
): ComposeDraft {
  const values = invoiceEmailValues(data, lang, now, dunning)
  return {
    to: recipientEmailOf(data),
    subject: tidySubject(fillPlaceholders(template.subject, values)),
    // An empty placeholder on its own line leaves no gap
    body: fillPlaceholders(template.body, values).replace(/\n{3,}/g, '\n\n')
  }
}
