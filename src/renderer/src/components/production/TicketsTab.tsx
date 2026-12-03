import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { formatShortDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/load-states'
import { UtilizationBar } from '@/components/event-hub/TicketsTab'
import type { ProductionDto } from '../../../../main/api/schemas/production.schema'
import { eur, parseAmount } from './money'
import { t, uiLocale } from '../../../../main/i18n/translate'
import { localIsoDate } from '../../../../main/utils/localDate'

const count = (value: number): string => value.toLocaleString(uiLocale())

/**
 * Ticket sales as reported by the ticketing system, typed in (one report per day, a second one
 * replaces it): sold against the capacity, and the gross revenue for the budget
 */
export function TicketsTab({ production }: { production: ProductionDto }) {
  const utils = trpcReact.useUtils()
  const refresh = () => void utils.production.invalidate()
  const onError = (error: { message: string }) =>
    toast.error(t('Meldung nicht gespeichert'), { description: error.message })
  const [reportDate, setReportDate] = useState(localIsoDate())
  const [sold, setSold] = useState('')
  const [revenue, setRevenue] = useState('')
  const save = trpcReact.production.saveTicketReport.useMutation({
    onSuccess: () => {
      setSold('')
      setRevenue('')
      refresh()
    },
    onError
  })
  const remove = trpcReact.production.deleteTicketReport.useMutation({
    onSettled: refresh,
    onError
  })
  const latest = production.tickets[0]
  const percent =
    latest && production.capacity ? Math.round((latest.sold / production.capacity) * 100) : null
  const soldValue = sold.trim() === '' ? null : Number(sold)
  const valid = soldValue !== null && Number.isInteger(soldValue) && soldValue >= 0

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">{t('Verkauft')}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {latest ? count(latest.sold) : '–'}
            {production.capacity && (
              <span className="text-base font-normal text-muted-foreground">
                {' '}
                / {count(production.capacity)}
              </span>
            )}
          </p>
          <div className="mt-2">
            <UtilizationBar percent={percent} />
          </div>
          {!production.capacity && (
            <p className="mt-1 text-xs text-muted-foreground">
              {t('Kapazität unter „Bearbeiten“ eintragen, dann zeigt sich die Auslastung.')}
            </p>
          )}
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">{t('Umsatz brutto')}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {latest?.revenue != null ? eur(latest.revenue) : '–'}
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">{t('Letzte Meldung')}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {latest ? formatShortDate(latest.reportDate) : '–'}
          </p>
        </div>
      </div>

      <form
        className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid)
            save.mutate({
              productionId: production.id,
              reportDate,
              sold: soldValue,
              revenue: parseAmount(revenue),
              note: ''
            })
        }}
      >
        <Input
          type="date"
          className="w-40"
          aria-label={t('Stand vom')}
          value={reportDate}
          onChange={(event) => setReportDate(event.target.value)}
        />
        <Input
          className="w-32"
          inputMode="numeric"
          placeholder={t('Verkauft')}
          aria-label={t('Tickets verkauft')}
          value={sold}
          onChange={(event) => setSold(event.target.value)}
        />
        <Input
          className="w-52"
          inputMode="decimal"
          placeholder={t('Umsatz brutto (optional)')}
          aria-label={t('Umsatz brutto')}
          value={revenue}
          onChange={(event) => setRevenue(event.target.value)}
        />
        <Button type="submit" disabled={!valid || save.isPending}>
          {t('Meldung speichern')}
        </Button>
      </form>

      {production.tickets.length === 0 ? (
        <EmptyState className="rounded-lg border px-4 py-8 text-center">
          {t('Noch keine Verkaufsmeldung. Trage den Stand aus deinem Ticketsystem ein.')}
        </EmptyState>
      ) : (
        <table className="w-full rounded-md border text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 font-medium">{t('Stand vom')}</th>
              <th className="px-3 py-2 text-right font-medium">{t('Verkauft')}</th>
              <th className="px-3 py-2 text-right font-medium">{t('Seit der Meldung davor')}</th>
              <th className="px-3 py-2 text-right font-medium">{t('Umsatz brutto')}</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {production.tickets.map((report, index) => {
              const before = production.tickets[index + 1]
              return (
                <tr key={report.id} className="group border-t">
                  <td className="px-3 py-2 tabular-nums">{formatShortDate(report.reportDate)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{count(report.sold)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                    {before
                      ? `${report.sold >= before.sold ? '+' : ''}${count(report.sold - before.sold)}`
                      : '–'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {report.revenue === null ? '–' : eur(report.revenue)}
                  </td>
                  <td className="pr-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label={t('Meldung löschen')}
                      onClick={() => remove.mutate({ id: report.id })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
