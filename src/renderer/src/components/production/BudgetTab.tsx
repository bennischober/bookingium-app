import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { BudgetKind, ProductionDto } from '../../../../main/api/schemas/production.schema'
import { eur, parseAmount } from './money'
import { t } from '../../../../main/i18n/translate'

/**
 * Tickets in the income: the plan is typed here, the actual is the latest sales report - one row,
 * so the revenue cannot be counted twice
 */
function TicketRow({ production }: { production: ProductionDto }) {
  const utils = trpcReact.useUtils()
  const { ticketPlan, ticketRevenue } = production.summary
  const [plan, setPlan] = useState(ticketPlan === null ? '' : String(ticketPlan))
  const update = trpcReact.production.update.useMutation({
    onSettled: () => void utils.production.invalidate(),
    onError: (error) => toast.error(t('Posten nicht gespeichert'), { description: error.message })
  })
  const save = () => {
    const value = plan.trim() === '' ? null : parseAmount(plan)
    if (value !== ticketPlan) update.mutate({ id: production.id, ticketPlan: value })
  }
  return (
    <tr className="border-t">
      <td className="px-3 py-2">
        {t('Tickets')}
        <span className="block text-xs text-muted-foreground">
          {t('Ist aus der letzten Verkaufsmeldung')}
        </span>
      </td>
      <td className="px-2 py-1 text-right">
        <Input
          className="h-8 text-right tabular-nums"
          inputMode="decimal"
          placeholder={t('Plan')}
          aria-label={t('Ticketumsatz geplant')}
          value={plan}
          onChange={(event) => setPlan(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        />
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {production.tickets.length === 0 ? '–' : eur(ticketRevenue)}
      </td>
      <td />
    </tr>
  )
}

/** One side of the budget (income or expenses) with a row to add a line */
function BudgetSide({
  production,
  kind,
  title
}: {
  production: ProductionDto
  kind: BudgetKind
  title: string
}) {
  const utils = trpcReact.useUtils()
  const refresh = () => void utils.production.invalidate()
  const onError = (error: { message: string }) =>
    toast.error(t('Posten nicht gespeichert'), { description: error.message })
  const remove = trpcReact.production.deleteBudgetLine.useMutation({ onSettled: refresh, onError })
  const [label, setLabel] = useState('')
  const [planned, setPlanned] = useState('')
  const [actual, setActual] = useState('')
  const save = trpcReact.production.saveBudgetLine.useMutation({
    onSuccess: () => {
      setLabel('')
      setPlanned('')
      setActual('')
      refresh()
    },
    onError
  })
  const lines = production.budget.filter((line) => line.kind === kind)
  const fees = kind === 'expense' ? production.summary.fees : 0
  const tickets = kind === 'income'
  const plannedTotal =
    lines.reduce((sum, line) => sum + line.planned, 0) +
    fees +
    (tickets ? (production.summary.ticketPlan ?? 0) : 0)
  const actualTotal =
    lines.reduce((sum, line) => sum + (line.actual ?? 0), 0) +
    (tickets ? production.summary.ticketRevenue : 0)

  return (
    <section className="min-w-0 flex-1">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <table className="w-full table-fixed rounded-md border text-sm">
        <thead className="bg-muted text-left">
          <tr>
            <th className="px-3 py-2 font-medium">{t('Posten')}</th>
            <th className="w-36 px-3 py-2 text-right font-medium">{t('Plan')}</th>
            <th className="w-36 px-3 py-2 text-right font-medium">{t('Ist')}</th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {kind === 'expense' && (
            <tr className="border-t text-muted-foreground">
              <td className="px-3 py-2">{t('Gagen (aus den Acts)')}</td>
              <td className="px-3 py-2 text-right tabular-nums">{eur(fees)}</td>
              <td className="px-3 py-2 text-right">–</td>
              <td />
            </tr>
          )}
          {tickets && <TicketRow production={production} />}
          {lines.map((line) => (
            <tr key={line.id} className="group border-t">
              <td className="px-3 py-2">{line.label}</td>
              <td className="px-3 py-2 text-right tabular-nums">{eur(line.planned)}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {line.actual === null ? '–' : eur(line.actual)}
              </td>
              <td className="pr-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={t('Posten löschen')}
                  onClick={() => remove.mutate({ id: line.id })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </td>
            </tr>
          ))}
          <tr className="border-t font-semibold">
            <td className="px-3 py-2">{t('Summe')}</td>
            <td className="px-3 py-2 text-right tabular-nums">{eur(plannedTotal)}</td>
            <td className="px-3 py-2 text-right tabular-nums">{eur(actualTotal)}</td>
            <td />
          </tr>
        </tbody>
      </table>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const plannedValue = parseAmount(planned) ?? 0
          if (label.trim())
            save.mutate({
              productionId: production.id,
              kind,
              label,
              planned: plannedValue,
              actual: parseAmount(actual)
            })
        }}
      >
        <Input
          className="flex-1"
          placeholder={
            kind === 'income' ? t('z. B. Sponsoring, Förderung, Bar') : t('z. B. PA, Security')
          }
          aria-label={t('Neuer Posten')}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Input
          className="w-28"
          inputMode="decimal"
          placeholder={t('Plan')}
          aria-label={t('Plan')}
          value={planned}
          onChange={(event) => setPlanned(event.target.value)}
        />
        <Input
          className="w-28"
          inputMode="decimal"
          placeholder={t('Ist')}
          aria-label={t('Ist')}
          value={actual}
          onChange={(event) => setActual(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!label.trim() || save.isPending}>
          {t('Hinzufügen')}
        </Button>
      </form>
    </section>
  )
}

/** Income and expenses of the own event; the act fees come in from the acts */
export function BudgetTab({ production }: { production: ProductionDto }) {
  const { summary } = production
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-6 lg:flex-row">
        <BudgetSide production={production} kind="income" title={t('Einnahmen')} />
        <BudgetSide production={production} kind="expense" title={t('Ausgaben')} />
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-2 rounded-md border bg-muted/40 px-4 py-3 text-sm">
        <p>
          <span className="text-muted-foreground">{t('Ergebnis geplant')} </span>
          <span
            className={cn(
              'font-semibold tabular-nums',
              summary.resultPlanned < 0 && 'text-destructive'
            )}
          >
            {eur(summary.resultPlanned)}
          </span>
        </p>
        {summary.withholding > 0 && (
          <p>
            <span className="text-muted-foreground">{t('Einzubehaltende Abzugsteuer')} </span>
            <span className="font-semibold tabular-nums">{eur(summary.withholding)}</span>
          </p>
        )}
      </div>
    </div>
  )
}
