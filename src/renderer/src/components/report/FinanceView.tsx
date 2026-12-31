import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, Download, Target, X } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn, formatShortDate } from '@/lib/utils'
import { ErrorState } from '@/components/load-states'
import { useExportToast } from '@/components/export/useExportToast'
import { ReceiptDialog } from '@/components/receipts/ReceiptDialog'
import { Button } from '@/components/ui/button'
import { SearchableSelect } from '@/components/ui/searchable-select'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { formatMoney } from '../../../../main/invoice/money'
import { fromCents } from '../../../../main/einvoice/amounts'
import { EXPENSE_KIND_LABELS, ExpenseKind } from '../../../../main/api/schemas/receipt.schema'
import type { FinanceInput, FinanceReportDto } from '../../../../main/api/schemas/finance.schema'
import { t, uiLocale } from '../../../../main/i18n/translate'
import { BudgetDialog } from './BudgetDialog'
import { FinanceChart } from './FinanceChart'

const euro = (cents: number): string => formatMoney(fromCents(cents), 'EUR', uiLocale())
const monthName = (month: string, style: 'long' | 'short' = 'long'): string =>
  new Date(`${month}-15T00:00:00`).toLocaleDateString(uiLocale(), { month: style, year: 'numeric' })
const kindLabel = (kind: ExpenseKind | ''): string =>
  kind ? EXPENSE_KIND_LABELS[kind] : t('Nicht angegeben')

const WHOLE_YEAR = 'year'
const NO_KIND = 'none'
const QUARTERS = ['q1', 'q2', 'q3', 'q4']
const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'))

/** "year", "q2" or "07" of a year as its first and last month */
function periodOf(year: number, part: string): { from: string; to: string } {
  const quarter = QUARTERS.indexOf(part)
  const [first, last] =
    part === WHOLE_YEAR
      ? ['01', '12']
      : quarter >= 0
        ? [MONTHS[quarter * 3], MONTHS[quarter * 3 + 2]]
        : [part, part]
  return { from: `${year}-${first}`, to: `${year}-${last}` }
}

/** "+12 %" against last year, '' when there is nothing to compare with */
function change(now: number, before: number): string {
  if (before <= 0) return ''
  const percent = Math.round(((now - before) / before) * 100)
  return `${percent > 0 ? '+' : ''}${percent} %`
}

function Card({
  title,
  note,
  children,
  action
}: {
  title: string
  note?: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="rounded-lg border bg-card">
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="font-medium">{title}</h2>
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Tile({ label, cents, note }: { label: string; cents: number; note?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold',
          cents < 0 && 'text-destructive dark:text-red-400'
        )}
      >
        {euro(cents)}
      </p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

const SHORT_LIST = 8

/** Amounts by name, largest first, each with its share as a bar; a click filters by it */
function Ranking({
  rows,
  empty,
  onPick
}: {
  rows: {
    key: string
    label: string
    cents: number
    previousCents: number
    note?: string
    /** Drawn as the bar's full length instead of the largest row */
    limitCents?: number | null
  }[]
  empty: string
  onPick: (key: string) => void
}) {
  const [all, setAll] = useState(false)
  const max = Math.max(...rows.map((row) => row.cents), 1)
  if (rows.length === 0) return <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>
  return (
    <>
      <ul className="divide-y">
        {(all ? rows : rows.slice(0, SHORT_LIST)).map((row) => {
          const over = !!row.limitCents && row.cents > row.limitCents
          return (
            <li key={row.key}>
              <button
                type="button"
                onClick={() => onPick(row.key)}
                className="block w-full px-4 py-2 text-left text-sm hover:bg-muted/50"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{row.label}</span>
                  <span className="shrink-0 tabular-nums">
                    {row.previousCents > 0 && (
                      <span className="mr-2 text-xs text-muted-foreground">
                        {change(row.cents, row.previousCents)}
                      </span>
                    )}
                    {euro(row.cents)}
                  </span>
                </span>
                <span className="mt-1 block h-1.5 rounded-full bg-muted" aria-hidden>
                  <span
                    className={cn(
                      'block h-full rounded-full',
                      over ? 'bg-amber-500' : 'bg-foreground/50'
                    )}
                    style={{
                      width: `${Math.min(100, Math.max(0, (row.cents / (row.limitCents || max)) * 100))}%`
                    }}
                  />
                </span>
                {row.note && (
                  <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    {over && <AlertTriangle className="h-3 w-3 text-amber-600" aria-hidden />}
                    {row.note}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {rows.length > SHORT_LIST && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="w-full border-t px-4 py-2 text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          {all ? t('Weniger anzeigen') : t('Alle {{count}} anzeigen', { count: rows.length })}
        </button>
      )}
    </>
  )
}

function hintText(hint: FinanceReportDto['hints'][number]): string {
  switch (hint.type) {
    case 'budget':
      return t('{{kind}}: {{cents}} ausgegeben, Budget {{limit}}.', {
        kind: kindLabel(hint.kind),
        cents: euro(hint.cents),
        limit: euro(hint.limitCents)
      })
    case 'risen':
      return t('{{name}} ist teurer geworden: zuletzt {{to}} statt {{from}}.', {
        name: hint.name,
        to: euro(hint.toCents),
        from: euro(hint.fromCents)
      })
    case 'kindUp':
      return t('{{kind}}: {{cents}}, im Vorjahr {{previous}}.', {
        kind: kindLabel(hint.kind),
        cents: euro(hint.cents),
        previous: euro(hint.previousCents)
      })
    case 'topSupplier':
      return t('{{percent}} % der Ausgaben gehen an {{name}} ({{cents}}).', {
        percent: hint.percent,
        name: hint.name,
        cents: euro(hint.cents)
      })
    case 'latePayer':
      return [
        hint.averageDaysLate > 0 &&
          t('{{name}} zahlt im Schnitt {{days}} Tage zu spät.', {
            name: hint.name,
            days: hint.averageDaysLate
          }),
        hint.overdue > 0 &&
          t('{{name}} hat überfällige Rechnungen: {{count}}.', {
            name: hint.name,
            count: hint.overdue
          })
      ]
        .filter(Boolean)
        .join(' ')
  }
}

/** What stands out, and what is missing for a full picture */
function Hints({ data }: { data: FinanceReportDto }) {
  const missing = [
    data.missing.kind > 0 && t('Ausgaben ohne „Wofür“: {{count}}.', { count: data.missing.kind }),
    data.missing.target > 0 &&
      t('Ausgaben ohne Show oder Tour: {{count}}.', { count: data.missing.target }),
    data.missing.amount > 0 &&
      t('Ohne Eurobetrag, nicht mitgezählt: {{count}}.', { count: data.missing.amount }),
    data.missing.date > 0 &&
      t('Belege ohne Datum, nicht mitgezählt: {{count}}.', { count: data.missing.date })
  ].filter(Boolean)
  const nothing = data.hints.length === 0 && data.losses.length === 0
  return (
    <Card title={t('Was auffällt')}>
      <ul className="space-y-2 px-4 py-3 text-sm">
        {data.losses.map((loss) => (
          <li key={`${loss.eventId}-${loss.name}`} className="flex gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
            <span>
              {loss.eventId === null ? (
                <span className="font-medium">{t('Tour: {{tour}}', { tour: loss.name })}</span>
              ) : (
                <Link
                  to="/events/$eventId"
                  params={{ eventId: String(loss.eventId) }}
                  className="font-medium hover:underline"
                >
                  {loss.name}
                </Link>
              )}{' '}
              {t('endet nach Kosten bei {{result}}.', { result: euro(loss.resultCents) })}
            </span>
          </li>
        ))}
        {data.hints.map((hint, index) => (
          <li key={index} className="flex gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
            <span>{hintText(hint)}</span>
          </li>
        ))}
        {nothing && (
          <li className="text-muted-foreground">{t('Nichts Auffälliges in diesem Zeitraum.')}</li>
        )}
      </ul>
      {missing.length > 0 && (
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          {missing.join(' ')}{' '}
          <Link to="/receipts" className="underline hover:text-foreground">
            {t('Zu den Belegen')}
          </Link>
        </p>
      )}
    </Card>
  )
}

const HEAD = 'px-4 py-2 font-medium'
const CELL = 'px-4 py-2'
const NUMBER = 'px-4 py-2 text-right tabular-nums'

function Table({ head, children }: { head: [string, boolean?][]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>
            {head.map(([label, number]) => (
              <th key={label} className={cn(HEAD, number && 'text-right')}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

const ENTRIES_SHOWN = 25

function Entries({
  entries,
  onOpenReceipt
}: {
  entries: FinanceReportDto['entries']
  onOpenReceipt: (id: number) => void
}) {
  const [shown, setShown] = useState(ENTRIES_SHOWN)
  return (
    <Card
      title={t('Einzelne Posten')}
      note={t('Alles, was in den Zahlen oben steckt. So kommt es auch in die CSV-Datei.')}
    >
      <Table
        head={[
          [t('Datum')],
          [t('Kunde / Lieferant')],
          [t('Wofür')],
          [t('Show / Tour')],
          [t('Betrag'), true]
        ]}
      >
        {entries.slice(0, shown).map((entry) => {
          const income = entry.source === 'invoice'
          const name =
            entry.party || entry.reference || (income ? t('Rechnung') : t('Ohne Lieferant'))
          return (
            <tr key={`${entry.source}-${entry.id}`} className="border-t">
              <td className={cn(CELL, 'tabular-nums')}>{formatShortDate(entry.date)}</td>
              <td className={CELL}>
                {income ? (
                  <Link
                    to="/invoices/$invoiceId"
                    params={{ invoiceId: String(entry.id) }}
                    className="font-medium hover:underline"
                  >
                    {name}
                  </Link>
                ) : entry.source === 'trip' ? (
                  <Link to="/trips" className="font-medium hover:underline">
                    {name}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="text-left font-medium hover:underline"
                    onClick={() => onOpenReceipt(entry.id)}
                  >
                    {name}
                  </button>
                )}
                {entry.party && entry.reference && (
                  <span className="block text-xs text-muted-foreground">{entry.reference}</span>
                )}
              </td>
              <td className={CELL}>{income ? t('Rechnung') : kindLabel(entry.expenseKind)}</td>
              <td className={CELL}>
                {entry.target || '–'}
                {entry.bandName && (
                  <span className="block text-xs text-muted-foreground">{entry.bandName}</span>
                )}
              </td>
              <td className={NUMBER}>
                {entry.cents === null ? '–' : euro(income ? entry.cents : -entry.cents)}
              </td>
            </tr>
          )
        })}
        {entries.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
              {t('Keine Rechnungen und Ausgaben in dieser Auswahl.')}
            </td>
          </tr>
        )}
      </Table>
      {entries.length > shown && (
        <button
          type="button"
          onClick={() => setShown(entries.length)}
          className="w-full border-t px-4 py-2 text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          {t('Alle {{count}} anzeigen', { count: entries.length })}
        </button>
      )}
    </Card>
  )
}

type Filters = Pick<FinanceInput, 'bandId' | 'customer' | 'supplier' | 'expenseKind'>

/** Einnahmen & Ausgaben: what came in, what was spent on what, and where to look closer */
export function FinanceView({ year }: { year: number }) {
  const utils = trpcReact.useUtils()
  const [part, setPart] = useState(WHOLE_YEAR)
  const [filters, setFilters] = useState<Filters>({})
  const [budgetsOpen, setBudgetsOpen] = useState(false)
  const [receiptId, setReceiptId] = useState<number | null>(null)
  const input: FinanceInput = { ...periodOf(year, part), ...filters }
  // staleTime 0: invoices, receipts and trips are edited on other pages
  const query = trpcReact.report.finance.useQuery(input, { staleTime: 0, keepPreviousData: true })
  const receipt = trpcReact.receipt.getById.useQuery(
    { id: receiptId ?? 0 },
    { enabled: receiptId !== null, staleTime: 0 }
  )
  const showExport = useExportToast()
  const exportCsv = trpcReact.dataExport.exportFinance.useMutation({
    onSuccess: showExport,
    onError: (e) => toast.error(t('Export fehlgeschlagen'), { description: e.message })
  })
  const pick = (patch: Filters) => setFilters((current) => ({ ...current, ...patch }))
  const data = query.data

  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!data) return null

  const named = (names: string[]) => names.map((name) => ({ value: name, label: name }))
  const costsOnly = filters.supplier !== undefined || filters.expenseKind !== undefined
  const filtered = Object.values(filters).some((value) => value !== undefined)
  const { previous } = data
  const compare = (now: number, before: number): string => {
    const label = previous.running
      ? t('Vorjahr bis {{date}}: {{amount}}', {
          date: formatShortDate(previous.until),
          amount: euro(before)
        })
      : t('Vorjahr: {{amount}}', { amount: euro(before) })
    return [label, change(now, before)].filter(Boolean).join(' · ')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={part} onValueChange={setPart}>
          <SelectTrigger className="w-40" aria-label={t('Zeitraum')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={WHOLE_YEAR}>{t('Ganzes Jahr')}</SelectItem>
            {QUARTERS.map((quarter, index) => (
              <SelectItem key={quarter} value={quarter}>
                {t('{{number}}. Quartal', { number: index + 1 })}
              </SelectItem>
            ))}
            {MONTHS.map((month) => (
              <SelectItem key={month} value={month}>
                {new Date(2000, Number(month) - 1, 1).toLocaleDateString(uiLocale(), {
                  month: 'long'
                })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SearchableSelect<number>
          className="w-44"
          aria-label={t('Band')}
          value={filters.bandId}
          onChange={(value) => pick({ bandId: value ?? undefined })}
          options={data.choices.bands.map((band) => ({ value: band.id, label: band.name }))}
          noneLabel={t('Alle Bands')}
          placeholder={t('Alle Bands')}
        />
        <SearchableSelect<string>
          className="w-44"
          aria-label={t('Kunde')}
          value={filters.customer}
          onChange={(value) => pick({ customer: value ?? undefined })}
          options={named(data.choices.customers)}
          noneLabel={t('Alle Kunden')}
          placeholder={t('Alle Kunden')}
        />
        <SearchableSelect<string>
          className="w-44"
          aria-label={t('Lieferant')}
          value={filters.supplier}
          onChange={(value) => pick({ supplier: value ?? undefined })}
          options={named(data.choices.suppliers)}
          noneLabel={t('Alle Lieferanten')}
          placeholder={t('Alle Lieferanten')}
        />
        <SearchableSelect<string>
          className="w-44"
          aria-label={t('Wofür')}
          value={filters.expenseKind === '' ? NO_KIND : filters.expenseKind}
          onChange={(value) =>
            pick({
              expenseKind:
                value === null ? undefined : value === NO_KIND ? '' : ExpenseKind.parse(value)
            })
          }
          options={[
            ...ExpenseKind.options.map((kind) => ({ value: kind, label: kindLabel(kind) })),
            { value: NO_KIND, label: kindLabel('') }
          ]}
          noneLabel={t('Wofür: alle')}
          placeholder={t('Wofür: alle')}
        />
        {filtered && (
          <Button variant="ghost" onClick={() => setFilters({})}>
            <X className="h-4 w-4" /> {t('Filter zurücksetzen')}
          </Button>
        )}
        <Button
          variant="outline"
          className="ml-auto"
          disabled={exportCsv.isLoading || data.entries.length === 0}
          onClick={() => exportCsv.mutate(input)}
        >
          <Download className="h-4 w-4" /> {t('Als CSV speichern')}
        </Button>
      </div>

      <div className={cn('space-y-6', query.isPreviousData && 'opacity-60')}>
        <div className="grid gap-4 md:grid-cols-3">
          {!costsOnly && (
            <Tile
              label={t('Einnahmen (Rechnungen, netto)')}
              cents={data.incomeCents}
              note={compare(data.incomeCents, previous.incomeCents)}
            />
          )}
          <Tile
            label={t('Ausgaben (Belege und Reisen, brutto)')}
            cents={data.expenseCents}
            note={compare(data.expenseCents, previous.expenseCents)}
          />
          {!costsOnly && (
            <Tile
              label={t('Ergebnis')}
              cents={data.resultCents}
              note={t('Überblick, keine Gewinnermittlung fürs Finanzamt')}
            />
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <FinanceChart months={data.months} costsOnly={costsOnly} />
          </div>
          <Hints data={data} />
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card
            title={t('Wofür gebe ich Geld aus?')}
            note={t('Prozent: gegenüber dem Vorjahr. Ein Klick filtert.')}
            action={
              <Button variant="outline" size="sm" onClick={() => setBudgetsOpen(true)}>
                <Target className="h-4 w-4" /> {t('Budgets')}
              </Button>
            }
          >
            <Ranking
              empty={t('Keine Ausgaben in dieser Auswahl.')}
              onPick={(key) => pick({ expenseKind: key === NO_KIND ? '' : ExpenseKind.parse(key) })}
              rows={data.kinds.map((row) => ({
                key: row.kind || NO_KIND,
                label: kindLabel(row.kind),
                cents: row.cents,
                previousCents: row.previousCents,
                limitCents: row.budgetCents,
                note:
                  row.budgetCents === null
                    ? undefined
                    : row.cents > row.budgetCents
                      ? t('{{amount}} über dem Budget von {{budget}}', {
                          amount: euro(row.cents - row.budgetCents),
                          budget: euro(row.budgetCents)
                        })
                      : t('Noch {{amount}} vom Budget von {{budget}}', {
                          amount: euro(row.budgetCents - row.cents),
                          budget: euro(row.budgetCents)
                        })
              }))}
            />
          </Card>
          <Card title={t('An wen?')} note={t('Prozent: gegenüber dem Vorjahr. Ein Klick filtert.')}>
            <Ranking
              empty={t('Keine Ausgaben in dieser Auswahl.')}
              onPick={(supplier) => pick({ supplier })}
              rows={data.suppliers.map((row) => ({
                key: row.name,
                label: row.name || t('Ohne Lieferant'),
                cents: row.cents,
                previousCents: row.previousCents
              }))}
            />
          </Card>
          {!costsOnly && (
            <Card
              title={t('Von wem kommt Geld?')}
              note={t('Prozent: gegenüber dem Vorjahr. Ein Klick filtert.')}
            >
              <Ranking
                empty={t('Keine Rechnungen in dieser Auswahl.')}
                onPick={(customer) => pick({ customer })}
                rows={data.customers.map((row) => ({
                  key: row.name,
                  label: row.name || t('Ohne Kunde'),
                  cents: row.cents,
                  previousCents: row.previousCents,
                  note:
                    row.payment.paid === 0
                      ? undefined
                      : row.payment.averageDaysLate > 0
                        ? t('zahlt im Schnitt {{days}} Tage zu spät', {
                            days: row.payment.averageDaysLate
                          })
                        : t('zahlt pünktlich')
                }))}
              />
            </Card>
          )}
          <Card
            title={t('Wiederkehrende Kosten')}
            note={t('Lieferanten mit ähnlichen Beträgen in mindestens drei Monaten eines Jahres')}
          >
            {data.recurring.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                {t('Keine wiederkehrenden Kosten gefunden.')}
              </p>
            ) : (
              <Table
                head={[
                  [t('Lieferant')],
                  [t('Zuletzt'), true],
                  [t('Ø pro Monat'), true],
                  [t('In 12 Monaten'), true]
                ]}
              >
                {data.recurring.map((row) => (
                  <tr key={row.name} className="border-t">
                    <td className={CELL}>
                      <span className="font-medium">{row.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {kindLabel(row.expenseKind)}
                      </span>
                    </td>
                    <td className={NUMBER}>{euro(row.lastCents)}</td>
                    <td className={NUMBER}>{euro(row.perMonthCents)}</td>
                    <td className={NUMBER}>{euro(row.totalCents)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

        {!costsOnly && (
          <Card
            title={t('Ergebnis je Band')}
            note={t(
              'Eine Ausgabe zählt für eine Band, wenn der Beleg unter „Kosten für“ einer Show oder Tour zugeordnet ist.'
            )}
          >
            <Table
              head={[
                [t('Band')],
                [t('Einnahmen'), true],
                [t('Ausgaben'), true],
                [t('Ergebnis'), true]
              ]}
            >
              {data.bands.map((row) => (
                <tr key={row.bandId ?? 'none'} className="border-t">
                  <td className={CELL}>
                    {row.bandId === null ? (
                      <span className="text-muted-foreground">{t('Ohne Band')}</span>
                    ) : (
                      <button
                        type="button"
                        className="font-medium hover:underline"
                        onClick={() => pick({ bandId: row.bandId ?? undefined })}
                      >
                        {row.bandName}
                      </button>
                    )}
                  </td>
                  <td className={NUMBER}>{euro(row.incomeCents)}</td>
                  <td className={NUMBER}>{euro(row.expenseCents)}</td>
                  <td
                    className={cn(
                      NUMBER,
                      row.resultCents < 0 && 'text-destructive dark:text-red-400'
                    )}
                  >
                    {euro(row.resultCents)}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
        )}

        <Entries key={JSON.stringify(input)} entries={data.entries} onOpenReceipt={setReceiptId} />

        <Card
          title={t('Ausblick')}
          note={t('Die nächsten drei Monate, unabhängig von Zeitraum und Filtern')}
        >
          <Table
            head={[
              [t('Monat')],
              [t('Offene Rechnungen (brutto)'), true],
              [t('Gagen ohne Rechnung (netto)'), true],
              [t('Wiederkehrende Kosten'), true]
            ]}
          >
            {data.outlook.map((row) => (
              <tr key={row.month} className="border-t">
                <td className={CELL}>{monthName(row.month)}</td>
                <td className={NUMBER}>{euro(row.dueCents)}</td>
                <td className={NUMBER}>{euro(row.uninvoicedCents)}</td>
                <td className={NUMBER}>{euro(row.recurringCents)}</td>
              </tr>
            ))}
          </Table>
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">
            {t(
              'Rechnungen zählen im Monat ihrer Fälligkeit, überfällige im laufenden Monat. Gagen sind bestätigte Shows ohne Rechnung, im Monat der Show.'
            )}
          </p>
        </Card>
      </div>

      {budgetsOpen && <BudgetDialog onClose={() => setBudgetsOpen(false)} />}
      {receiptId !== null && receipt.data?.id === receiptId && (
        <ReceiptDialog
          open
          receipt={receipt.data}
          onOpenChange={(open) => {
            if (!open) setReceiptId(null)
          }}
          onSaved={() => void utils.report.invalidate()}
        />
      )}
    </div>
  )
}
