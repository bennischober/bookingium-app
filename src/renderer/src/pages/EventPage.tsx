import { ExportButton } from '@/components/export/ExportButton'
import {
  LIST_CHUNK_SIZE,
  infiniteListOptions,
  listRows,
  listTotal,
  useListSorting,
  useListSearch,
  useListSessionState
} from '@/hooks/useListQuery'
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { trpcReact } from '@/lib/trpc'
import { type ColumnDef } from '@tanstack/react-table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DataTable } from '@/components/data-table'
import { CreateEventWizard } from '@/components/forms/CreateEventWizard'
import { Archive, Building2, Copy, FileSpreadsheet, Trash2 } from 'lucide-react'
import { DuplicateEventWizard } from '@/components/event-wizard/DuplicateEventWizard'
import { TourImportDialog } from '@/components/tour-import/TourImportDialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { AgencyBookingsView } from '@/components/agency/AgencyBookingsView'
import { toast } from '@/lib/toast'
import { cn, formatShortDate } from '@/lib/utils'
import type { DealMemoListItemDto } from 'src/main/api/schemas/deal_memo.schema'
import { confirmAction, confirmDelete } from '@/lib/confirm'
import { useListSearchActions } from '@/hooks/useListSearchActions'
import { ListPageHeader, ListToolbar } from '@/components/ListPageHeader'
import { RowActionButton, RowActions } from '@/components/row-action-button'
import { EventSelectionActions } from '@/components/event-list/EventSelectionActions'
import { localIsoDate } from '@/lib/followUps'
import { keepShownRows } from '@/lib/rowSelection'
import { isPastEvent, PAST_EVENT_ROW_CLASS } from '@/components/event-list/pastEvent'
import { STATUS_LABELS, STATUS_STYLES, statusText } from '@/components/event-hub/constants'
import { DealMemoStatus } from '../../../main/api/schemas/deal_memo.schema'
import { t } from '../../../main/i18n/translate'

const ALL_TOURS = '__all__'
const ALL_STATUSES = 'all'
type StatusFilter = DealMemoStatus | typeof ALL_STATUSES
const isStatusFilter = (value: string): value is StatusFilter =>
  value === ALL_STATUSES || DealMemoStatus.safeParse(value).success

type DateFilter = 'all' | 'upcoming'
const isDateFilter = (value: string): value is DateFilter => value === 'all' || value === 'upcoming'

type EventView = 'list' | 'archive' | 'agency'
const isEventView = (value: string): value is EventView =>
  value === 'list' || value === 'archive' || value === 'agency'

export function EventPage() {
  const { sorting, setSorting, sortInput } = useListSorting('events', { id: 'date', desc: false })
  const [search, setSearch] = useListSearch('events')
  const [wizardOpen, setWizardOpen] = useState(false)
  // #199: the event a new date is made from
  const [duplicateId, setDuplicateId] = useState<number | null>(null)
  // D3: the archive view replaces the list while it is open; so do the agency bookings (#103)
  const [view, setView] = useListSessionState<EventView>('events:view', 'list', isEventView)
  const showArchive = view === 'archive'
  const navigate = useNavigate()

  const utils = trpcReact.useUtils()

  // ?create=true from the search palette and the "+ Neu" menu
  // ?filter=pending from the dashboard's "Unbestätigt" tile
  const [status, setStatus] = useListSessionState<StatusFilter>(
    'events:status',
    ALL_STATUSES,
    isStatusFilter
  )
  // Today's show still counts as upcoming, as in the list's greying (isPastEvent)
  const [dates, setDates] = useListSessionState<DateFilter>('events:dates', 'all', isDateFilter)
  useListSearchActions({
    onCreate: () => setWizardOpen(true),
    onFilter: (filter) => isStatusFilter(filter) && setStatus(filter)
  })

  // Tour filter: kept for the session like the search; a tour no event names any more is ignored
  const [tour, setTour] = useListSessionState<string>('events:tour', ALL_TOURS)
  const tours = trpcReact.tourImport.tours.useQuery()
  const tourKnown = tour !== ALL_TOURS && (tours.data ?? []).includes(tour)
  const [tourImportOpen, setTourImportOpen] = useState(false)

  // #200: events picked for a status change or archiving
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())

  const events = trpcReact.dealMemo.getAllPaginated.useInfiniteQuery(
    {
      pageSize: LIST_CHUNK_SIZE,
      search: search || undefined,
      tour: tourKnown ? tour : undefined,
      status: status === ALL_STATUSES ? undefined : status,
      from: dates === 'upcoming' ? localIsoDate() : undefined,
      ...sortInput
    },
    infiniteListOptions
  )

  const deleteMutation = trpcReact.dealMemo.delete.useMutation({
    onSuccess: () => {
      utils.dealMemo.getAllPaginated.invalidate()
      toast.success(t('Event gelöscht'))
    },
    onError: (e) => toast.error(t('Event konnte nicht gelöscht werden'), { description: e.message })
  })

  // D3: the normal way out of the working view - nothing is destroyed
  const archiveMutation = trpcReact.dealMemo.archive.useMutation({
    onSuccess: () => {
      utils.dealMemo.getAllPaginated.invalidate()
      toast.success(t('Event archiviert'))
    },
    onError: (e) =>
      toast.error(t('Event konnte nicht archiviert werden'), { description: e.message })
  })

  const restoreMutation = trpcReact.dealMemo.restore.useMutation({
    onSuccess: () => {
      utils.dealMemo.listArchived.invalidate()
      utils.dealMemo.getAllPaginated.invalidate()
      toast.success(t('Event wiederhergestellt'))
    },
    onError: (e) =>
      toast.error(t('Event konnte nicht wiederhergestellt werden'), { description: e.message })
  })

  // D3: the archive view - archived events are out of every other surface
  const archived = trpcReact.dealMemo.listArchived.useQuery(undefined, { enabled: showArchive })

  const handleArchive = async (id: number, name: string) => {
    if (
      await confirmAction({
        title: t('Event „{{name}}“ archivieren?', { name }),
        description: t(
          'Das Event verschwindet aus den Listen und dem Kalender. Rechnungen, Dokumente und Wiedervorlagen bleiben erhalten, und es lässt sich jederzeit wiederherstellen.'
        ),
        confirmLabel: t('Archivieren')
      })
    ) {
      archiveMutation.mutate(id)
    }
  }

  const handleDelete = async (id: number, name: string) => {
    if (await confirmDelete(t('Event „{{name}}“ löschen?', { name }))) deleteMutation.mutate(id)
  }

  // Only events the list still shows stay picked (after a search, a filter, an archive)
  const rows = listRows(events.data)
  const shown = keepShownRows(
    selected,
    rows.map((row) => row.id)
  )
  if (shown !== selected) setSelected(shown)

  const columns: ColumnDef<DealMemoListItemDto>[] = [
    {
      accessorKey: 'name',
      header: t('Event'),
      cell: (info) => <span className="font-medium">{info.getValue() as string}</span>
    },
    {
      accessorKey: 'date',
      header: t('Datum'),
      cell: (info) => {
        const val = info.getValue() as string
        if (!val) return '-'
        return formatShortDate(val)
      }
    },
    {
      accessorKey: 'bandName',
      header: t('Band'),
      cell: (info) => info.getValue() as string
    },
    {
      accessorKey: 'venueName',
      header: t('Club / Festival'),
      cell: (info) => (info.getValue() as string | null) ?? '-'
    },
    {
      // The venue's city, so a list of shows reads like a route
      accessorKey: 'venueCity',
      header: t('Ort'),
      cell: (info) => (info.getValue() as string | null) || '-'
    },
    {
      accessorKey: 'tour',
      header: t('Tour'),
      cell: (info) => (info.getValue() as string) || '-'
    },
    {
      accessorKey: 'status',
      header: t('Status'),
      cell: (info) => {
        const status = (info.getValue() as string) || 'pending'
        return (
          <Badge variant="outline" className={cn('whitespace-nowrap', STATUS_STYLES[status] ?? '')}>
            {statusText(info.row.original)}
          </Badge>
        )
      }
    },
    {
      id: 'actions',
      header: t('Aktionen'),
      cell: ({ row }) => {
        const event = row.original
        return (
          <RowActions>
            <RowActionButton
              icon={Copy}
              label={t('Duplizieren')}
              onClick={() => setDuplicateId(event.id)}
            />
            <RowActionButton
              icon={Archive}
              label={t('Archivieren')}
              onClick={() => handleArchive(event.id, event.name)}
            />
            <RowActionButton
              icon={Trash2}
              label={t('Löschen')}
              destructive
              onClick={() => handleDelete(event.id, event.name)}
            />
          </RowActions>
        )
      }
    }
  ]

  return (
    <div className="flex h-full min-h-0 w-full flex-col p-6">
      <ListPageHeader title={t('Events')} description={t('Shows, Touren und Angebote verwalten.')}>
        {/* #103: shows other agencies booked - read-only, imported from their export */}
        <Button variant="outline" onClick={() => setView(view === 'agency' ? 'list' : 'agency')}>
          <Building2 className="h-4 w-4" />{' '}
          {view === 'agency' ? t('Agenturbuchungen schließen') : t('Agenturbuchungen')}
        </Button>
        {/* D3: archived events are out of every working view, and findable here */}
        <Button variant="outline" onClick={() => setView(view === 'archive' ? 'list' : 'archive')}>
          <Archive className="h-4 w-4" /> {showArchive ? t('Archiv schließen') : t('Archiv')}
        </Button>
      </ListPageHeader>

      {view === 'agency' ? (
        <AgencyBookingsView />
      ) : showArchive ? (
        <section aria-label={t('Archiv')} className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t(
              'Archivierte Events sind aus den Listen und dem Kalender verschwunden. Rechnungen, Dokumente und Wiedervorlagen sind erhalten.'
            )}
          </p>
          {archived.isLoading ? (
            <p className="text-sm text-muted-foreground">{t('Archiv wird geladen…')}</p>
          ) : (archived.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('Das Archiv ist leer.')}</p>
          ) : (
            <ul className="rounded-lg border" aria-label={t('Archivierte Events')}>
              {(archived.data ?? []).map((event) => (
                <li
                  key={event.id}
                  className="flex items-center gap-3 border-b px-3 py-2 text-sm last:border-b-0"
                >
                  <span className="w-24 shrink-0 text-muted-foreground">
                    {formatShortDate(event.date)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate({ to: '/events/$eventId', params: { eventId: String(event.id) } })
                    }
                    className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
                  >
                    {event.name}
                  </button>
                  <span className="shrink-0 text-muted-foreground">{event.bandName ?? ''}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => restoreMutation.mutate(event.id)}
                    disabled={restoreMutation.isPending}
                  >
                    {t('Wiederherstellen')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          itemLabel={{ singular: t('Event'), plural: t('Events') }}
          selection={{
            selected,
            onChange: setSelected,
            getId: (event) => event.id,
            actions: (
              <EventSelectionActions ids={[...selected]} onDone={() => setSelected(new Set())} />
            )
          }}
          hasMore={events.hasNextPage ?? false}
          isLoadingMore={events.isFetchingNextPage}
          onLoadMore={() => void events.fetchNextPage()}
          sorting={sorting}
          onSortingChange={setSorting}
          filtered={Boolean(search) || tourKnown || status !== ALL_STATUSES || dates !== 'all'}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={t('Events filtern…')}
          isLoading={events.isLoading}
          error={events.error}
          onRetry={() => void events.refetch()}
          total={listTotal(events.data)}
          actionButton={
            <ListToolbar createLabel={t('+ Neues Event')} onCreate={() => setWizardOpen(true)}>
              <Select value={dates} onValueChange={(value) => setDates(value as DateFilter)}>
                <SelectTrigger className="w-44" aria-label={t('Zeitraum')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('Alle Termine')}</SelectItem>
                  <SelectItem value="upcoming">{t('Nur zukünftige')}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
                <SelectTrigger className="w-40" aria-label={t('Status')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_STATUSES}>{t('Alle Status')}</SelectItem>
                  {DealMemoStatus.options.map((value) => (
                    <SelectItem key={value} value={value}>
                      {STATUS_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(tours.data ?? []).length > 0 && (
                <Select value={tourKnown ? tour : ALL_TOURS} onValueChange={setTour}>
                  <SelectTrigger className="w-48" aria-label={t('Tour')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_TOURS}>{t('Alle Touren')}</SelectItem>
                    {(tours.data ?? []).map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button variant="outline" onClick={() => setTourImportOpen(true)}>
                <FileSpreadsheet className="h-4 w-4" /> {t('Tourdaten importieren')}
              </Button>
              <ExportButton list="events" sort={sortInput} search={search} />
            </ListToolbar>
          }
          onRowClick={(event) =>
            navigate({ to: '/events/$eventId', params: { eventId: String(event.id) } })
          }
          rowClassName={(event) => (isPastEvent(event.date) ? PAST_EVENT_ROW_CLASS : undefined)}
        />
      )}

      <TourImportDialog open={tourImportOpen} onOpenChange={setTourImportOpen} />

      <DuplicateEventWizard sourceId={duplicateId} onClose={() => setDuplicateId(null)} />

      <CreateEventWizard
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onSuccess={(memo) => {
          setWizardOpen(false)
          navigate({ to: '/events/$eventId', params: { eventId: String(memo.id) } })
        }}
      />
    </div>
  )
}

export default EventPage
