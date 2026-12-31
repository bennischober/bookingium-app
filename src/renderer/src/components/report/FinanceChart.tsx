import { formatMoney } from '../../../../main/invoice/money'
import { fromCents } from '../../../../main/einvoice/amounts'
import type { FinanceReportDto } from '../../../../main/api/schemas/finance.schema'
import { t, uiLocale } from '../../../../main/i18n/translate'

const euro = (cents: number): string => formatMoney(fromCents(cents), 'EUR', uiLocale())

// Checked for color blindness and contrast on both surfaces; the table below names every value
const INCOME = 'bg-[#257de0] dark:bg-[#338ced]'
const EXPENSE = 'bg-[#f47230] dark:bg-[#e76624]'

/** Income and expenses side by side per month, with the same numbers as a table */
export function FinanceChart({
  months,
  costsOnly
}: {
  months: FinanceReportDto['months']
  costsOnly: boolean
}) {
  const series = [
    ...(costsOnly ? [] : [{ key: 'incomeCents' as const, label: t('Einnahmen'), color: INCOME }]),
    { key: 'expenseCents' as const, label: t('Ausgaben'), color: EXPENSE }
  ]
  const max = Math.max(...months.flatMap((month) => series.map((s) => month[s.key])), 0)
  const name = (month: string, style: 'short' | 'long') =>
    new Date(`${month}-15T00:00:00`).toLocaleDateString(uiLocale(), { month: style })
  return (
    <figure className="flex h-full flex-col rounded-lg border bg-card p-4">
      <figcaption className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
        <span className="font-medium">{t('Pro Monat')}</span>
        {series.length > 1 && (
          <span className="flex gap-4 text-xs text-muted-foreground">
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-sm ${s.color}`} aria-hidden />
                {s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div className="relative flex h-48 items-end gap-1 border-b border-border" role="list">
        {max > 0 && (
          <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-border">
            <span className="absolute -top-2 left-0 bg-card pr-1 text-[10px] text-muted-foreground tabular-nums">
              {euro(max)}
            </span>
          </span>
        )}
        {months.map((month) => (
          <div
            key={month.month}
            role="listitem"
            tabIndex={0}
            aria-label={`${name(month.month, 'long')}: ${series
              .map((s) => `${s.label} ${euro(month[s.key])}`)
              .join(', ')}`}
            className="group relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
          >
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 rounded border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow group-hover:block group-focus-visible:block">
              {series.map((s) => (
                <span key={s.key} className="flex items-center gap-1.5">
                  <span className={`h-0.5 w-3 ${s.color}`} aria-hidden />
                  <span className="font-medium tabular-nums">{euro(month[s.key])}</span>
                  <span className="text-muted-foreground">{s.label}</span>
                </span>
              ))}
            </span>
            {series.map((s) => (
              <div
                key={s.key}
                className={`w-full max-w-6 rounded-t ${s.color}`}
                style={{ height: max > 0 ? `${(Math.max(0, month[s.key]) / max) * 100}%` : 0 }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-center text-xs text-muted-foreground" aria-hidden>
        {months.map((month) => (
          <span key={month.month} className="flex-1">
            {name(month.month, 'short')}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground">
          {t('Als Tabelle')}
        </summary>
        <table className="mt-2 w-full">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">{t('Monat')}</th>
              {series.map((s) => (
                <th key={s.key} className="py-1 text-right font-medium">
                  {s.label}
                </th>
              ))}
              {!costsOnly && <th className="py-1 text-right font-medium">{t('Ergebnis')}</th>}
            </tr>
          </thead>
          <tbody>
            {months.map((month) => (
              <tr key={month.month} className="border-t tabular-nums">
                <td className="py-1">{name(month.month, 'long')}</td>
                {series.map((s) => (
                  <td key={s.key} className="py-1 text-right">
                    {euro(month[s.key])}
                  </td>
                ))}
                {!costsOnly && (
                  <td className="py-1 text-right">
                    {euro(month.incomeCents - month.expenseCents)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
