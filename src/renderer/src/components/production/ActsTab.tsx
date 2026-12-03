import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/load-states'
import {
  ACT_CHECK_LABELS,
  ActCheck,
  type ProductionDto
} from '../../../../main/api/schemas/production.schema'
import { ActDialog } from './ActDialog'
import { dayName } from './productionFormat'
import { eur } from './money'
import { t } from '../../../../main/i18n/translate'

/**
 * The acts as a checklist matrix: one row per act, one column per thing the promoter needs
 * from it or does for it (rider, stage plot, set list for GEMA/AKM …). A tick saves at once;
 * the act's name opens its event page for contract, hotel, documents and mails.
 */
export function ActsTab({ production }: { production: ProductionDto }) {
  const [adding, setAdding] = useState(false)
  const utils = trpcReact.useUtils()
  const setCheck = trpcReact.production.setActCheck.useMutation({
    // The tick shows at once; the refetch afterwards brings the server's state
    onMutate: ({ eventId, item, done }) =>
      utils.production.get.setData({ id: production.id }, (current) =>
        current
          ? {
              ...current,
              acts: current.acts.map((act) =>
                act.eventId !== eventId
                  ? act
                  : {
                      ...act,
                      done: done ? [...act.done, item] : act.done.filter((entry) => entry !== item),
                      open: done ? act.open.filter((entry) => entry !== item) : [...act.open, item]
                    }
              )
            }
          : current
      ),
    onSettled: () => void utils.production.invalidate(),
    onError: (error) => toast.error(t('Nicht gespeichert'), { description: error.message })
  })
  const stageName = (id: number | null) =>
    production.stages.find((stage) => stage.id === id)?.name ?? '–'
  const anyForeign = production.acts.some((act) => act.foreignTaxResident)
  const items = ActCheck.options.filter((item) => item !== 'withholding' || anyForeign)

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" />
          {t('Act hinzufügen')}
        </Button>
      </div>

      {production.acts.length === 0 ? (
        <EmptyState className="rounded-lg border px-4 py-8 text-center">
          {t('Noch keine Acts. Füge Bands hinzu – sie erscheinen dann auch im Kalender.')}
        </EmptyState>
      ) : (
        <div className="overflow-auto rounded-md border">
          <table className="w-full text-sm" aria-label={t('Acts')}>
            <thead className="sticky top-0 z-10 bg-muted text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{t('Act')}</th>
                <th className="px-3 py-2 font-medium">{t('Spielzeit')}</th>
                <th className="px-3 py-2 text-right font-medium">{t('Gage')}</th>
                {items.map((item) => (
                  <th
                    key={item}
                    className="h-28 w-9 px-1 pb-2 align-bottom text-xs font-medium"
                    title={ACT_CHECK_LABELS[item]}
                  >
                    <span className="inline-block -rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">
                      {ACT_CHECK_LABELS[item]}
                    </span>
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">{t('Offen')}</th>
              </tr>
            </thead>
            <tbody>
              {production.acts.map((act) => (
                <tr
                  key={act.eventId}
                  className={cn(
                    'border-t hover:bg-muted/50',
                    act.status === 'cancelled' && 'text-muted-foreground line-through'
                  )}
                >
                  <td className="whitespace-nowrap px-3 py-2">
                    <Link
                      to="/events/$eventId"
                      params={{ eventId: String(act.eventId) }}
                      className="font-medium hover:underline"
                    >
                      {act.bandName}
                    </Link>
                    {act.foreignTaxResident && (
                      <span className="ml-2 text-xs text-muted-foreground">{t('Ausland')}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted-foreground">
                    {dayName(act.date)} · {stageName(act.stageId)}
                    {act.setStart && ` · ${act.setStart}–${act.setEnd ?? ''}`}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {act.fee === null ? '–' : eur(act.fee)}
                    {act.withholding !== null && (
                      <span className="block text-xs text-muted-foreground">
                        {t('davon Abzugsteuer {{amount}}', { amount: eur(act.withholding) })}
                      </span>
                    )}
                  </td>
                  {items.map((item) => {
                    const applies = item !== 'withholding' || act.foreignTaxResident
                    return (
                      <td key={item} className="px-1 py-2 text-center">
                        {applies && (
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-primary"
                            checked={act.done.includes(item)}
                            aria-label={`${act.bandName}: ${ACT_CHECK_LABELS[item]}`}
                            onChange={(event) =>
                              setCheck.mutate({
                                eventId: act.eventId,
                                item,
                                done: event.target.checked
                              })
                            }
                          />
                        )}
                      </td>
                    )
                  })}
                  <td className="px-3 py-2 text-right tabular-nums">
                    {act.open.length === 0 ? (
                      <span className="text-green-700 dark:text-green-400">{t('fertig')}</span>
                    ) : (
                      act.open.length
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && <ActDialog production={production} open onOpenChange={setAdding} />}
    </div>
  )
}
