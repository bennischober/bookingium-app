import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { formatShortDate } from '@/lib/utils'
import { FinanceView } from '@/components/report/FinanceView'
import { KskList } from '@/components/report/KskList'
import { ListPageHeader } from '@/components/ListPageHeader'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatMoney } from '../../../main/invoice/money'
import type { YearReportDto } from '../../../main/api/schemas/report.schema'
import { t, uiLocale } from '../../../main/i18n/translate'

const euro = (value: number): string => formatMoney(value, 'EUR', uiLocale())
const percent = (part: number, whole: number): string =>
  whole > 0 ? `${Math.round((part / whole) * 100)} %` : '–'

// Payment states: reserved colors, always shown with their icon and label
const PAID = 'bg-emerald-600 dark:bg-emerald-500'
const OPEN = 'bg-slate-400 dark:bg-slate-500'
const OVERDUE = 'bg-amber-500 dark:bg-amber-400'

function Section({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

/** Fees per month as bars, one series: the title names it, each bar has its tooltip */
function MonthChart({ months, year }: { months: YearReportDto['months']; year: number }) {
  const max = Math.max(...months.map((month) => month.fees + month.pendingFees), 0)
  const now = new Date()
  const current = now.getFullYear() === year ? now.getMonth() + 1 : null
  const monthName = (month: number) =>
    new Date(2000, month - 1, 1).toLocaleDateString(uiLocale(), { month: 'short' })
  const best = months.reduce((top, month) => (month.fees > top.fees ? month : top), months[0])
  return (
    <figure className="flex h-full flex-col rounded-lg border bg-card p-4">
      <figcaption className="mb-4 flex items-baseline justify-between gap-4">
        <span className="font-medium">{t('Gagen pro Monat (netto)')}</span>
        {best.fees > 0 && (
          <span className="text-xs text-muted-foreground">
            {t('Stärkster Monat: {{month}} mit {{fees}}', {
              month: monthName(best.month),
              fees: euro(best.fees)
            })}
          </span>
        )}
      </figcaption>
      <div
        className="relative flex min-h-40 flex-1 items-end gap-2 border-b border-border"
        role="list"
      >
        {max > 0 && (
          <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border">
            <span className="absolute -top-2 left-0 bg-card pr-1 text-[10px] text-muted-foreground tabular-nums">
              {euro(max)}
            </span>
          </span>
        )}
        {months.map((month) => {
          const label = [
            t('{{month}}: {{fees}} aus {{count}} Shows', {
              month: monthName(month.month),
              fees: euro(month.fees),
              count: month.shows
            }),
            month.pendingFees > 0 &&
              t('zzgl. {{fee}} unbestätigt', { fee: euro(month.pendingFees) })
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <div
              key={month.month}
              role="listitem"
              aria-label={label}
              title={label}
              className="group relative flex h-full flex-1 flex-col justify-end"
            >
              <span className="pointer-events-none absolute -top-6 left-1/2 z-10 hidden -translate-x-1/2 rounded bg-popover px-1.5 py-0.5 text-[11px] whitespace-nowrap text-popover-foreground shadow group-hover:block tabular-nums">
                {euro(month.fees)}
              </span>
              {month.pendingFees > 0 && (
                <div
                  className="w-full rounded-t border border-b-0 border-dashed border-foreground/40"
                  style={{ height: `${(month.pendingFees / max) * 100}%` }}
                />
              )}
              <div
                className={`w-full ${month.pendingFees > 0 ? '' : 'rounded-t'} transition-colors ${
                  month.month === current
                    ? 'bg-foreground/80'
                    : 'bg-foreground/40 group-hover:bg-foreground/80'
                }`}
                style={{ height: max > 0 ? `${(month.fees / max) * 100}%` : 0 }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex gap-2 text-center text-xs text-muted-foreground">
        {months.map((month) => (
          <span
            key={month.month}
            className={`flex-1 ${month.month === current ? 'font-medium text-foreground' : ''}`}
          >
            {monthName(month.month)}
          </span>
        ))}
      </div>
    </figure>
  )
}

/** Of what was invoiced: paid, open and overdue as one bar with a legend */
function PaymentSplit({ data }: { data: YearReportDto }) {
  const openNotDue = Math.max(0, data.open - data.overdue)
  const parts = [
    { key: 'paid', label: t('Bezahlt'), value: data.paid, color: PAID, Icon: CheckCircle2 },
    {
      key: 'open',
      label: t('Noch nicht fällig'),
      value: openNotDue,
      color: OPEN,
      Icon: Clock
    },
    {
      key: 'overdue',
      label: t('Überfällig'),
      value: data.overdue,
      color: OVERDUE,
      Icon: AlertTriangle
    }
  ]
  const whole = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0)
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm text-muted-foreground">{t('Abgerechnet (netto)')}</p>
          <p className="text-3xl font-semibold tabular-nums">{euro(data.invoiced)}</p>
        </div>
        <p className="text-sm text-muted-foreground">
          {t('{{percent}} bezahlt', { percent: percent(data.paid, data.invoiced) })}
        </p>
      </div>
      <div
        className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={parts.map((part) => `${part.label}: ${euro(part.value)}`).join(', ')}
      >
        {whole > 0 &&
          parts
            .filter((part) => part.value > 0)
            .map((part) => (
              <div
                key={part.key}
                className={part.color}
                style={{ width: `${(part.value / whole) * 100}%` }}
                title={`${part.label}: ${euro(part.value)}`}
              />
            ))}
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {parts.map(({ key, label, value, color, Icon }) => (
          <li key={key} className="flex items-start gap-2">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${color}`} />
            <div>
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {label}
              </p>
              <p className="font-medium tabular-nums">{euro(value)}</p>
            </div>
          </li>
        ))}
      </ul>
      {data.otherCurrencyInvoices > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {t('{{count}} Rechnungen in anderer Währung nicht mitgerechnet', {
            count: data.otherCurrencyInvoices
          })}
        </p>
      )}
    </div>
  )
}

const OPEN_LIST_SIZE = 8

/** The invoices still waiting for money, overdue first */
function OpenInvoices({ invoices }: { invoices: YearReportDto['openInvoices'] }) {
  const [all, setAll] = useState(false)
  const shown = all ? invoices : invoices.slice(0, OPEN_LIST_SIZE)
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-baseline justify-between border-b px-4 py-3">
        <p className="font-medium">{t('Offene Rechnungen')}</p>
        <p className="text-xs text-muted-foreground">{t('Noch offen (brutto)')}</p>
      </div>
      {invoices.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
          {t('Alle Rechnungen dieses Jahres sind bezahlt.')}
        </p>
      ) : (
        <ul className="divide-y">
          {shown.map((invoice) => (
            <li key={invoice.id}>
              <Link
                to="/invoices/$invoiceId"
                params={{ invoiceId: String(invoice.id) }}
                className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted/50"
              >
                {invoice.overdue ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                ) : (
                  <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {invoice.number !== null
                      ? t('Rechnung {{number}}', { number: invoice.number })
                      : t('Rechnung')}
                    {invoice.recipient && (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        · {invoice.recipient}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[
                      invoice.bandName,
                      invoice.dueDate &&
                        (invoice.overdue
                          ? t('überfällig seit {{date}}', {
                              date: formatShortDate(invoice.dueDate)
                            })
                          : t('fällig am {{date}}', { date: formatShortDate(invoice.dueDate) }))
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-medium">{euro(invoice.openGross)}</p>
                  {invoice.openGross < invoice.gross && (
                    <p className="text-xs text-muted-foreground">
                      {t('von {{total}}', { total: euro(invoice.gross) })}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {invoices.length > OPEN_LIST_SIZE && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="w-full border-t px-4 py-2 text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          {all
            ? t('Weniger anzeigen')
            : t('Alle {{count}} offenen Rechnungen anzeigen', { count: invoices.length })}
        </button>
      )}
    </div>
  )
}

/** Paid share of a band's invoices as a thin bar under the amount */
function PaidBar({ paid, invoiced }: { paid: number; invoiced: number }) {
  if (invoiced <= 0) return null
  const share = Math.min(1, Math.max(0, paid / invoiced))
  return (
    <div className="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden>
      <div className={`h-full ${PAID}`} style={{ width: `${share * 100}%` }} />
    </div>
  )
}

/** Auswertung: income and expenses, what a year brought per band and month, and the KSK list */
export default function ReportPage() {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const years = trpcReact.report.years.useQuery()
  const report = trpcReact.report.year.useQuery({ year })
  const choices = [...new Set([thisYear, ...(years.data ?? [])])].sort((a, b) => b - a)
  const data = report.data

  return (
    <div className="w-full space-y-8 p-6">
      <ListPageHeader
        title={t('Auswertung')}
        description={t('Was reinkommt, wofür Geld rausgeht und was sich lohnt.')}
      >
        <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
          <SelectTrigger className="w-32" aria-label={t('Jahr')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {choices.map((choice) => (
              <SelectItem key={choice} value={String(choice)}>
                {choice}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ListPageHeader>

      <Tabs defaultValue="finance">
        <TabsList>
          <TabsTrigger value="finance">{t('Einnahmen & Ausgaben')}</TabsTrigger>
          <TabsTrigger value="shows">{t('Shows & Rechnungen')}</TabsTrigger>
          <TabsTrigger value="ksk">KSK</TabsTrigger>
        </TabsList>
        <TabsContent value="finance" className="mt-4">
          <FinanceView year={year} />
        </TabsContent>
        <TabsContent value="shows" className="mt-4 space-y-8">
          {report.isError && <p className="text-destructive">{report.error.message}</p>}
          {data && (
            <>
              <Section
                title={t('Shows & Gagen')}
                description={t(
                  'Gagen zählen, sobald die Show bestätigt ist. Beträge netto in Euro.'
                )}
              >
                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
                    <StatTile
                      label={t('Shows')}
                      value={data.shows.toLocaleString(uiLocale())}
                      note={t('davon {{count}} bestätigt', { count: data.confirmed })}
                    />
                    <StatTile
                      label={t('Gagen (netto)')}
                      value={euro(data.fees)}
                      note={
                        [
                          data.confirmed > 0 &&
                            t('Ø {{fee}} pro Show', { fee: euro(data.fees / data.confirmed) }),
                          data.pendingFees > 0 &&
                            t('zzgl. {{fee}} unbestätigt', { fee: euro(data.pendingFees) })
                        ]
                          .filter(Boolean)
                          .join(' · ') || undefined
                      }
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <MonthChart months={data.months} year={year} />
                  </div>
                </div>
              </Section>

              <Section
                title={t('Rechnungen & Zahlungen')}
                description={t(
                  'Bezahlt zählt auch Teilzahlungen, die im Kontoauszug einer Rechnung zugeordnet sind.'
                )}
              >
                <div className="grid gap-4 lg:grid-cols-2">
                  <PaymentSplit data={data} />
                  <OpenInvoices invoices={data.openInvoices} />
                </div>
              </Section>

              <Section title={t('Je Band')}>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left">
                      <tr>
                        <th className="px-4 py-2 font-medium">{t('Band')}</th>
                        <th className="px-4 py-2 text-right font-medium">{t('Shows')}</th>
                        <th className="px-4 py-2 text-right font-medium">{t('Gagen (netto)')}</th>
                        <th className="px-4 py-2 text-right font-medium">
                          {t('Abgerechnet (netto)')}
                        </th>
                        <th className="px-4 py-2 text-right font-medium">{t('Bezahlt')}</th>
                        <th className="px-4 py-2 text-right font-medium">{t('Offen')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.bands.map((row) => (
                        <tr key={row.bandId ?? 'none'} className="border-t">
                          <td className="px-4 py-2">
                            {row.bandId === null ? (
                              <span className="text-muted-foreground">{t('Ohne Band')}</span>
                            ) : (
                              <Link
                                to="/band/$bandId"
                                params={{ bandId: String(row.bandId) }}
                                className="font-medium hover:underline"
                              >
                                {row.bandName}
                              </Link>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right tabular-nums">
                            {row.shows}
                            {row.confirmed !== row.shows && (
                              <span className="text-muted-foreground"> ({row.confirmed})</span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right tabular-nums">
                            {euro(row.fees)}
                            {row.pendingFees > 0 && (
                              <span className="block text-xs text-muted-foreground">
                                {t('zzgl. {{fee}} unbestätigt', { fee: euro(row.pendingFees) })}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right tabular-nums">
                            {euro(row.invoiced)}
                          </td>
                          <td className="px-4 py-2 tabular-nums">
                            <div className="flex items-center justify-end gap-2">
                              <PaidBar paid={row.paid} invoiced={row.invoiced} />
                              {euro(row.paid)}
                            </div>
                          </td>
                          <td
                            className={`px-4 py-2 text-right tabular-nums ${
                              row.open > 0 ? 'font-medium' : 'text-muted-foreground'
                            }`}
                          >
                            {euro(row.open)}
                          </td>
                        </tr>
                      ))}
                      {data.bands.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                            {t('In diesem Jahr gibt es noch keine Shows und Rechnungen.')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {data.bands.some((row) => row.confirmed !== row.shows) && (
                    <p className="border-t px-4 py-2 text-xs text-muted-foreground">
                      {t('In Klammern: davon bestätigt.')}
                    </p>
                  )}
                </div>
              </Section>
            </>
          )}
        </TabsContent>
        <TabsContent value="ksk" className="mt-4">
          <Section
            title={t('Künstlersozialkasse (KSK)')}
            description={t(
              'Honorare an Selbstständige aus Musik, Foto, Grafik und Text, für die Meldung bis 31. März des Folgejahres.'
            )}
          >
            <KskList year={year} />
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  )
}
