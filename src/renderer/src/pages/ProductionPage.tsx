import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { dateRange } from '@/components/production/productionFormat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { ListPageHeader } from '@/components/ListPageHeader'
import { EmptyState } from '@/components/load-states'
import { t } from '../../../main/i18n/translate'

/** Name, days, site and promoting company: the rest comes on the event's page */
function CreateDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const navigate = useNavigate()
  const venues = trpcReact.venue.getListItems.useQuery(undefined, { enabled: open })
  const companies = trpcReact.company.getListItems.useQuery(undefined, { enabled: open })
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [venueId, setVenueId] = useState<number | null>(null)
  const [organizerCompanyId, setOrganizer] = useState<number | null>(null)
  const create = trpcReact.production.create.useMutation({
    onSuccess: (id) => {
      onOpenChange(false)
      void navigate({ to: '/productions/$productionId', params: { productionId: String(id) } })
    },
    onError: (error) =>
      toast.error(t('Event konnte nicht angelegt werden'), { description: error.message })
  })
  const valid = name.trim() !== '' && startDate !== ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('Neues Event')}</DialogTitle>
          <DialogDescription>
            {t(
              'Pflichten und Verwertungsgesellschaft (GEMA, AKM, SUISA) richten sich nach dem Land der Veranstalter-Firma.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          id="production-create"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid)
              create.mutate({
                name,
                startDate,
                endDate: endDate || startDate,
                venueId,
                organizerCompanyId
              })
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="production-name">{t('Name')}</Label>
            <Input
              id="production-name"
              autoFocus
              placeholder={t('z. B. Summer Sound 2027')}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="production-start">{t('Erster Tag')}</Label>
              <Input
                id="production-start"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="production-end">{t('Letzter Tag')}</Label>
              <Input
                id="production-end"
                type="date"
                min={startDate}
                value={endDate}
                placeholder={startDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="production-venue">{t('Ort (optional)')}</Label>
            <SearchableSelect
              id="production-venue"
              value={venueId}
              onChange={setVenueId}
              options={(venues.data ?? []).map((venue) => ({ value: venue.id, label: venue.name }))}
              noneLabel={t('Noch offen')}
              searchPlaceholder={t('Ort suchen…')}
              emptyText={t('Kein Ort gefunden.')}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="production-organizer">{t('Veranstalter')}</Label>
            <SearchableSelect
              id="production-organizer"
              value={organizerCompanyId}
              onChange={setOrganizer}
              options={(companies.data ?? []).map((company) => ({
                value: company.id,
                label: company.name
              }))}
              noneLabel={t('Standardfirma')}
              searchPlaceholder={t('Firma suchen…')}
              emptyText={t('Keine Firma gefunden.')}
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Abbrechen')}
          </Button>
          <Button type="submit" form="production-create" disabled={!valid || create.isPending}>
            {t('Anlegen')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Own events (festivals, shows we promote), newest first */
export default function ProductionPage() {
  const navigate = useNavigate()
  const list = trpcReact.production.list.useQuery()
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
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
            </p>
          </button>
        ))}
      </div>

      {creating && <CreateDialog open onOpenChange={setCreating} />}
    </div>
  )
}
