import { Link } from '@tanstack/react-router'
import { PartyPopper } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { t } from '../../../../main/i18n/translate'

/**
 * Shown on the page of an act booked for one of our own events: we are the promoter and pay the
 * fee, so its advancing and money live on the event's page
 */
export function ProductionActNotice({ productionId }: { productionId: number }) {
  const production = trpcReact.production.get.useQuery({ id: productionId })
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
      <PartyPopper className="h-4 w-4 text-primary" />
      <span>{t('Act eures eigenen Events – ihr seid Veranstalter und zahlt die Gage.')}</span>
      <Link
        to="/productions/$productionId"
        params={{ productionId: String(productionId) }}
        search={{ tab: 'acts' }}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {t('Zu {{name}}', { name: production.data?.name ?? t('Event') })}
      </Link>
    </div>
  )
}
