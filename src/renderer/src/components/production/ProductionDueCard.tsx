import { useNavigate } from '@tanstack/react-router'
import { trpcReact } from '@/lib/trpc'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { dateRange } from './productionFormat'
import { t } from '../../../../main/i18n/translate'

/**
 * Dashboard card: own events with duties (GEMA/AKM, permits, insurance …) overdue or due within
 * a week, each opening its Pflichten tab. Hidden while there are none.
 */
export function ProductionDueCard() {
  const navigate = useNavigate()
  const due = (trpcReact.production.list.useQuery().data ?? []).filter(
    (entry) => !entry.archived && entry.dueTasks > 0
  )
  if (due.length === 0) return null

  return (
    <Card role="region" aria-labelledby="production-due-title">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle id="production-due-title">{t('Fällige Pflichten eigener Events')}</CardTitle>
        <Button variant="ghost" size="sm" onClick={() => navigate({ to: '/productions' })}>
          {t('Alle eigenen Events')}
        </Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-lg border">
          {due.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/60"
                onClick={() =>
                  navigate({
                    to: '/productions/$productionId',
                    params: { productionId: String(entry.id) },
                    search: { tab: 'tasks' }
                  })
                }
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{entry.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {dateRange(entry.startDate, entry.endDate)}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-amber-700 dark:text-amber-400">
                  {t(entry.dueTasks === 1 ? '1 Pflicht fällig' : '{{count}} Pflichten fällig', {
                    count: entry.dueTasks
                  })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
