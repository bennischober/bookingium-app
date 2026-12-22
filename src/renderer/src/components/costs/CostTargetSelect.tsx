import { trpcReact } from '@/lib/trpc'
import { formatShortDate } from '@/lib/utils'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { t } from '../../../../main/i18n/translate'

type Target = { dealMemoId: number | null; tour: string }

/** "Kosten für": the show or tour a receipt or trip counts for (Ergebnis) */
export function CostTargetSelect({
  id,
  value,
  onChange
}: {
  id: string
  value: Target
  onChange: (target: Target) => void
}) {
  const targets = trpcReact.showResult.targets.useQuery()
  return (
    <div>
      <Label htmlFor={id} className="mb-1 block">
        {t('Kosten für')}
      </Label>
      <SearchableSelect<string>
        id={id}
        value={
          value.dealMemoId ? `event:${value.dealMemoId}` : value.tour ? `tour:${value.tour}` : null
        }
        onChange={(next) =>
          onChange({
            dealMemoId: next?.startsWith('event:') ? Number(next.slice(6)) : null,
            tour: next?.startsWith('tour:') ? next.slice(5) : ''
          })
        }
        options={[
          ...(targets.data?.tours ?? []).map((tour) => ({
            value: `tour:${tour}`,
            label: t('Tour: {{tour}}', { tour })
          })),
          ...(targets.data?.events ?? []).map((event) => ({
            value: `event:${event.id}`,
            label: `${formatShortDate(event.date)} ${event.name}`
          }))
        ]}
        noneLabel={t('Nicht zugeordnet')}
        placeholder={t('Nicht zugeordnet')}
        searchPlaceholder={t('Show oder Tour suchen…')}
      />
    </div>
  )
}
