import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { cn } from '@/lib/utils'
import { dateRange } from '@/components/production/productionFormat'
import { Button } from '@/components/ui/button'
import { ListPageHeader } from '@/components/ListPageHeader'
import { ProductionDialog } from '@/components/production/ProductionDialog'
import { EmptyState } from '@/components/load-states'
import { useListSearchActions } from '@/hooks/useListSearchActions'
import { t } from '../../../main/i18n/translate'

/** Own events (festivals, shows we promote), newest first */
export default function ProductionPage() {
  const navigate = useNavigate()
  const list = trpcReact.production.list.useQuery()
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  // "+ Neu" → Eigenes Event
  useListSearchActions({ onCreate: () => setCreating(true) })
  const all = list.data ?? []
  const shown = all.filter((entry) => showArchived || !entry.archived)

  return (
    <div className="flex h-full min-h-0 w-full flex-col p-6">
      <ListPageHeader
        title={t('Eigene Events')}
        description={t(
          'Festivals und Konzerte, die ihr selbst veranstaltet: Line-up, Timetable, Advancing, Pflichten und Budget.'
        )}
      >
        {all.some((entry) => entry.archived) && (
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((value) => !value)}>
            {showArchived ? t('Archiv ausblenden') : t('Archiv zeigen')}
          </Button>
        )}
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" />
          {t('Neues Event')}
        </Button>
      </ListPageHeader>

      {list.isLoading && <p className="text-sm text-muted-foreground">{t('Wird geladen…')}</p>}
      {!list.isLoading && shown.length === 0 && (
        <EmptyState className="rounded-lg border px-4 py-8 text-center">
          {t(
            'Noch kein eigenes Event. Mit „Neues Event“ legst du ein Festival oder Konzert an, das ihr selbst veranstaltet.'
          )}
        </EmptyState>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() =>
              void navigate({
                to: '/productions/$productionId',
                params: { productionId: String(entry.id) }
              })
            }
            className={cn(
              'rounded-lg border p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring',
              entry.archived && 'opacity-60'
            )}
          >
            <p className="font-semibold">{entry.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {dateRange(entry.startDate, entry.endDate)}
              {entry.venueName && ` · ${entry.venueName}`}
            </p>
            <p className="mt-3 text-sm">
              {t('{{acts}} Acts', { acts: entry.actCount })}
              <span className="text-muted-foreground"> · </span>
              <span className={cn(entry.openTasks > 0 && 'text-amber-700 dark:text-amber-400')}>
                {t('{{count}} offene Pflichten', { count: entry.openTasks })}
              </span>
              {entry.dueTasks > 0 && (
                <span className="text-amber-700 dark:text-amber-400">
                  {' '}
                  {t('({{count}} fällig)', { count: entry.dueTasks })}
                </span>
              )}
            </p>
          </button>
        ))}
      </div>

      {creating && <ProductionDialog open onOpenChange={setCreating} />}
    </div>
  )
}
