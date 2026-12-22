import { Link } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { formatShortDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useExportToast } from '@/components/export/useExportToast'
import { formatMoney } from '../../../../main/invoice/money'
import { fromCents } from '../../../../main/einvoice/amounts'
import { t, uiLocale } from '../../../../main/i18n/translate'

const euro = (cents: number): string => formatMoney(fromCents(cents), 'EUR', uiLocale())

/** The year's fees to artists, as the Künstlersozialkasse wants them by 31 March */
export function KskList({ year }: { year: number }) {
  // staleTime 0: receipts and acts are edited on other pages
  const { data, error } = trpcReact.report.ksk.useQuery({ year }, { staleTime: 0 })
  const showResult = useExportToast()
  const exportKsk = trpcReact.dataExport.exportKsk.useMutation({
    onSuccess: showResult,
    onError: (e) => toast.error(t('Export fehlgeschlagen'), { description: e.message })
  })
  if (error) return <p className="text-destructive">{error.message}</p>
  if (!data) return null
  if (data.rows.length === 0)
    return (
      <p className="rounded-lg border px-4 py-6 text-sm text-muted-foreground">
        {t(
          'Keine Honorare in diesem Jahr. Bei einem Beleg trägst du sie unter „Honorar für die KSK“ ein, Acts eigener Events kommen von selbst dazu.'
        )}
      </p>
    )
  const missing = data.rows.filter((row) => row.feeCents === null).length
  return (
    <div className="overflow-hidden rounded-lg border text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <ul className="space-y-0.5">
          {data.totals.map((total) => (
            <li key={total.companyName}>
              {total.companyName || t('Ohne eigene Firma')}:{' '}
              <span className="font-semibold tabular-nums">{euro(total.feeCents)}</span>
            </li>
          ))}
        </ul>
        <Button
          variant="outline"
          disabled={exportKsk.isPending}
          onClick={() => exportKsk.mutate({ year })}
        >
          <Download className="h-4 w-4" /> {t('Als CSV speichern')}
        </Button>
      </div>
      <table className="w-full">
        <thead className="bg-muted/50 text-left">
          <tr>
            <th className="px-4 py-2 font-medium">{t('Datum')}</th>
            <th className="px-4 py-2 font-medium">{t('Name')}</th>
            <th className="px-4 py-2 font-medium">{t('Beleg / Zahlung an')}</th>
            <th className="px-4 py-2 text-right font-medium">{t('Honorar (netto)')}</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr
              key={`${row.kind}-${row.id}`}
              className={`border-t ${row.exempt ? 'text-muted-foreground' : ''}`}
            >
              <td className="px-4 py-2 tabular-nums">{formatShortDate(row.date)}</td>
              <td className="px-4 py-2">
                {row.kind === 'act' ? (
                  <Link
                    to="/events/$eventId"
                    params={{ eventId: String(row.id) }}
                    className="font-medium hover:underline"
                  >
                    {row.artist}
                  </Link>
                ) : (
                  <span className="font-medium">{row.artist}</span>
                )}
              </td>
              <td className="px-4 py-2">
                {row.detail}
                {row.exempt && (
                  <span className="block text-xs">
                    {t('Zahlung an eine Gesellschaft, nicht meldepflichtig')}
                  </span>
                )}
              </td>
              <td className="px-4 py-2 text-right tabular-nums">
                {row.feeCents === null ? '–' : euro(row.feeCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        {missing > 0 && `${t('{{count}} Acts sind ohne Gage.', { count: missing })} `}
        {t(
          'Belege zählen am Tag der Zahlung, sonst am Belegdatum; Acts eigener Events am Showtag, bis ihr Beleg zugeordnet ist. Bitte vor der Meldung prüfen.'
        )}
      </p>
    </div>
  )
}
