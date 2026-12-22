import { trpcReact } from '@/lib/trpc'
import { cn, formatShortDate } from '@/lib/utils'
import { ErrorState } from '@/components/load-states'
import { formatMoney } from '../../../../main/invoice/money'
import { fromCents } from '../../../../main/einvoice/amounts'
import type { ShowResultInput } from '../../../../main/api/schemas/show_result.schema'
import { t, uiLocale } from '../../../../main/i18n/translate'

const euro = (cents: number): string => formatMoney(fromCents(cents), 'EUR', uiLocale())

/** Ergebnis: what the show or tour brings in after commissions, trips and receipts */
export function ShowResult(scope: ShowResultInput) {
  const input = 'tour' in scope ? { tour: scope.tour } : { eventId: scope.eventId }
  // staleTime 0: fees, receipts and trips are edited on other pages
  const query = trpcReact.showResult.get.useQuery(input, { staleTime: 0 })
  const data = query.data
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!data) return null
  const rows = [
    { label: t('Gagen der bestätigten Shows'), cents: data.feeCents },
    { label: t('Agenturprovision'), cents: -data.agencyCents },
    { label: t('Managementbeteiligung'), cents: -data.managementCents },
    { label: t('Reisekostenabrechnungen'), cents: -data.tripCents },
    { label: t('Belege (brutto)'), cents: -data.receiptCents }
  ].filter((row, index) => index === 0 || row.cents !== 0)
  const hints = [
    data.pending > 0 &&
      t('{{count}} Shows sind noch unbestätigt und zählen nicht mit.', { count: data.pending }),
    data.withoutFee > 0 && t('{{count}} Shows sind ohne Gage.', { count: data.withoutFee }),
    data.uncounted > 0 &&
      t('{{count}} Kosten ohne Eurobetrag zählen nicht mit.', { count: data.uncounted })
  ].filter(Boolean)
  return (
    <section
      className={cn('max-w-2xl space-y-3 text-sm', 'tour' in scope && 'mt-6')}
      aria-label={t('Ergebnis nach Kosten')}
    >
      {'tour' in scope && <h3 className="text-base font-semibold">{t('Ergebnis nach Kosten')}</h3>}
      <dl className="rounded-lg border">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 px-4 py-1.5">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="tabular-nums">{euro(row.cents)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t px-4 py-2 font-semibold">
          <dt>{t('Ergebnis nach Kosten')}</dt>
          <dd className={cn('tabular-nums', data.resultCents < 0 && 'text-destructive')}>
            {euro(data.resultCents)}
          </dd>
        </div>
      </dl>
      {hints.map((hint) => (
        <p key={String(hint)} className="text-xs text-amber-700 dark:text-amber-400">
          {hint}
        </p>
      ))}
      {data.costs.length > 0 && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            {t('Einzelne Kosten ({{count}})', { count: data.costs.length })}
          </summary>
          <ul className="mt-2 divide-y rounded border">
            {data.costs.map((cost) => (
              <li key={`${cost.kind}-${cost.id}`} className="flex gap-3 px-3 py-1.5">
                <span className="w-24 shrink-0 text-muted-foreground tabular-nums">
                  {cost.date ? formatShortDate(cost.date) : '–'}
                </span>
                <span className="min-w-0 flex-1 truncate">{cost.label}</span>
                <span className="tabular-nums">{cost.cents === null ? '–' : euro(cost.cents)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-muted-foreground">
        {t(
          'Gage nach Abrechnung, sonst Garantie, netto. Belege und Reisen ordnest du dort unter „Kosten für“ zu.'
        )}
      </p>
    </section>
  )
}
