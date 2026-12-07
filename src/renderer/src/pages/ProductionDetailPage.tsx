import { useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { Archive, ArchiveRestore, ArrowLeft, FolderInput, Pencil } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn, formatShortDate } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TimetableTab } from '@/components/production/TimetableTab'
import { ActsTab } from '@/components/production/ActsTab'
import { TasksTab } from '@/components/production/TasksTab'
import { BudgetTab } from '@/components/production/BudgetTab'
import { PassesTab } from '@/components/production/PassesTab'
import { ShiftsTab } from '@/components/production/ShiftsTab'
import { TicketsTab } from '@/components/production/TicketsTab'
import { ProductionDialog } from '@/components/production/ProductionDialog'
import { ProductionFolderDialog } from '@/components/production/ProductionFolderDialog'
import { eur } from '@/components/production/money'
import {
  dateRange,
  isProductionTab,
  type ProductionTab
} from '@/components/production/productionFormat'
import {
  ACT_CHECK_LABELS,
  RIGHTS_SOCIETY_LABELS,
  type ProductionDto
} from '../../../main/api/schemas/production.schema'
import { t, uiLocale } from '../../../main/i18n/translate'

function Tile({
  label,
  value,
  hint,
  warn
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  warn?: boolean
}) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-2xl font-semibold tabular-nums', warn && 'text-destructive')}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** What is next: the open duties by date and the acts that still owe the most */
function Overview({
  production,
  onTab
}: {
  production: ProductionDto
  onTab: (tab: ProductionTab) => void
}) {
  const openTasks = production.tasks.filter((task) => task.doneAt === null)
  const overdue = openTasks.filter((task) => task.overdue).length
  const readyActs = production.acts.filter((act) => act.open.length === 0).length
  const nextTasks = openTasks.filter((task) => task.dueDate).slice(0, 5)
  const behind = [...production.acts]
    .filter((act) => act.open.length > 0 && act.status !== 'cancelled')
    .sort((a, b) => b.open.length - a.open.length)
    .slice(0, 5)
  const openSlots = production.shifts.reduce(
    (sum, shift) => sum + Math.max(0, shift.needed - shift.helpers.length),
    0
  )
  const sold = production.tickets[0]?.sold

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Tile
          label={t('Acts')}
          value={production.acts.length}
          hint={t('{{ready}} komplett vorbereitet', { ready: readyActs })}
        />
        <Tile
          label={t('Offene Pflichten')}
          value={openTasks.length}
          warn={overdue > 0}
          hint={overdue > 0 ? t('{{count}} überfällig', { count: overdue }) : undefined}
        />
        <Tile
          label={t('Ergebnis geplant')}
          value={eur(production.summary.resultPlanned)}
          warn={production.summary.resultPlanned < 0}
          hint={t('Gagen {{fees}}', { fees: eur(production.summary.fees) })}
        />
        <Tile
          label={t('Musikrechte')}
          value={RIGHTS_SOCIETY_LABELS[production.rightsSociety]}
          hint={
            production.summary.withholding > 0
              ? t('Abzugsteuer {{amount}}', { amount: eur(production.summary.withholding) })
              : undefined
          }
        />
        <Tile
          label={t('Tickets verkauft')}
          value={sold === undefined ? '–' : sold.toLocaleString(uiLocale())}
          hint={
            production.capacity
              ? t('von {{capacity}}', { capacity: production.capacity.toLocaleString(uiLocale()) })
              : undefined
          }
        />
        <Tile
          label={t('Helfer gesucht')}
          value={production.shifts.length === 0 ? '–' : openSlots}
          warn={openSlots > 0}
          hint={t('{{count}} Schichten', { count: production.shifts.length })}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t('Nächste Fristen')}</h3>
            <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onTab('tasks')}>
              {t('Alle Pflichten')}
            </Button>
          </div>
          {nextTasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('Keine offenen Fristen.')}</p>
          ) : (
            <ul className="divide-y rounded-md border text-sm">
              {nextTasks.map((task) => (
                <li key={task.id} className="flex justify-between gap-3 px-3 py-2">
                  <span>{task.title}</span>
                  <span
                    className={cn(
                      'shrink-0 tabular-nums text-muted-foreground',
                      task.overdue && 'font-medium text-destructive'
                    )}
                  >
                    {formatShortDate(task.dueDate as string)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t('Advancing offen')}</h3>
            <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onTab('acts')}>
              {t('Alle Acts')}
            </Button>
          </div>
          {behind.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {production.acts.length === 0
                ? t('Noch keine Acts.')
                : t('Alle Acts sind vorbereitet.')}
            </p>
          ) : (
            <ul className="divide-y rounded-md border text-sm">
              {behind.map((act) => (
                <li key={act.eventId} className="px-3 py-2">
                  <span className="font-medium">{act.bandName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t('fehlt')}: {act.open.map((item) => ACT_CHECK_LABELS[item]).join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

/** An own event: overview, timetable, acts with their checklist, duties and budget */
export default function ProductionDetailPage() {
  const navigate = useNavigate()
  const { productionId } = useParams({ strict: false }) as { productionId: string }
  const search = useSearch({ strict: false }) as { tab?: ProductionTab }
  const id = Number(productionId)
  const query = trpcReact.production.get.useQuery({ id }, { enabled: Number.isInteger(id) })
  const utils = trpcReact.useUtils()
  const update = trpcReact.production.update.useMutation({
    onSuccess: () => void utils.production.invalidate(),
    onError: (error) => toast.error(t('Nicht gespeichert'), { description: error.message })
  })
  const [editing, setEditing] = useState(false)
  const [readingFolder, setReadingFolder] = useState(false)
  const tab = search.tab ?? 'overview'
  const setTab = (next: ProductionTab) =>
    void navigate({
      to: '/productions/$productionId',
      params: { productionId },
      search: { tab: next },
      replace: true
    })

  if (query.isLoading)
    return <p className="p-6 text-sm text-muted-foreground">{t('Wird geladen…')}</p>
  const production = query.data
  if (!production)
    return <p className="p-6 text-sm text-muted-foreground">{t('Event nicht gefunden.')}</p>

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-auto p-6">
      <Button
        variant="ghost"
        size="sm"
        className="mb-2 w-fit"
        onClick={() => void navigate({ to: '/productions' })}
      >
        <ArrowLeft className="h-4 w-4" />
        {t('Eigene Events')}
      </Button>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {production.name}
            {production.archived && (
              <Badge variant="secondary" className="ml-3 align-middle">
                {t('Archiviert')}
              </Badge>
            )}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {dateRange(production.startDate, production.endDate)}
            {production.venueName && ` · ${production.venueName}`}
            {production.organizerName &&
              ` · ${t('Veranstalter: {{name}}', { name: production.organizerName })}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReadingFolder(true)}
            title={t('Verträge, Rechnungen, Daysheets und Abrechnungen der Acts einlesen')}
          >
            <FolderInput className="h-4 w-4" />
            {t('Ordner einlesen')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" />
            {t('Bearbeiten')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={update.isPending}
            onClick={() => update.mutate({ id: production.id, archived: !production.archived })}
          >
            {production.archived ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            {production.archived ? t('Aus dem Archiv holen') : t('Archivieren')}
          </Button>
        </div>
      </div>
      {editing && <ProductionDialog production={production} open onOpenChange={setEditing} />}
      <ProductionFolderDialog
        productionId={production.id}
        startDate={production.startDate}
        open={readingFolder}
        onOpenChange={setReadingFolder}
      />

      <Tabs value={tab} onValueChange={(value) => isProductionTab(value) && setTab(value)}>
        <TabsList className="mb-6 h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="overview">{t('Übersicht')}</TabsTrigger>
          <TabsTrigger value="timetable">{t('Timetable')}</TabsTrigger>
          <TabsTrigger value="acts">
            {t('Acts & Advancing')} ({production.acts.length})
          </TabsTrigger>
          <TabsTrigger value="passes">{t('Pässe & Gäste')}</TabsTrigger>
          <TabsTrigger value="shifts">{t('Helfer')}</TabsTrigger>
          <TabsTrigger value="tickets">{t('Tickets')}</TabsTrigger>
          <TabsTrigger value="tasks">{t('Pflichten')}</TabsTrigger>
          <TabsTrigger value="budget">{t('Budget')}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <Overview production={production} onTab={setTab} />
        </TabsContent>
        <TabsContent value="timetable">
          <TimetableTab production={production} />
        </TabsContent>
        <TabsContent value="acts">
          <ActsTab production={production} />
        </TabsContent>
        <TabsContent value="passes">
          <PassesTab production={production} />
        </TabsContent>
        <TabsContent value="shifts">
          <ShiftsTab production={production} />
        </TabsContent>
        <TabsContent value="tickets">
          <TicketsTab production={production} />
        </TabsContent>
        <TabsContent value="tasks">
          <TasksTab production={production} />
        </TabsContent>
        <TabsContent value="budget">
          <BudgetTab production={production} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
