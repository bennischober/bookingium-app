import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ListPageHeader } from '@/components/ListPageHeader'
import { CreateEventWizard } from '@/components/forms/CreateEventWizard'
import { Tip } from '@/components/Tip'
import { buildOccupancy, daysBetween, type OccupancyKind } from '@/lib/occupancy'
import { t, uiLocale } from '../../../main/i18n/translate'
import { localIsoDate } from '../../../main/utils/localDate'

const KIND_CLASS: Record<OccupancyKind, string> = {
  confirmed: 'bg-green-600 text-white dark:bg-green-500',
  option: 'bg-amber-400 text-amber-950',
  pending: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100',
  agency: 'bg-sky-200 text-sky-900 dark:bg-sky-900 dark:text-sky-100',
  // hatched: the band itself is away
  blocked:
    'bg-[repeating-linear-gradient(135deg,theme(colors.slate.300)_0_4px,transparent_4px_8px)] dark:bg-[repeating-linear-gradient(135deg,theme(colors.slate.600)_0_4px,transparent_4px_8px)]'
}

const KIND_LABEL: Record<OccupancyKind, string> = {
  confirmed: t('Bestätigt'),
  option: t('Option'),
  pending: t('Anfrage'),
  agency: t('Andere Agentur'),
  blocked: t('Sperrtermin')
}

/** First and last day of the month `offset` months from now, as YYYY-MM-DD */
function monthRange(offset: number): { from: string; to: string; label: string } {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  return {
    from: localIsoDate(first),
    to: localIsoDate(last),
    label: first.toLocaleDateString(uiLocale(), { month: 'long', year: 'numeric' })
  }
}

const isWeekend = (iso: string): boolean => [0, 6].includes(new Date(`${iso}T00:00:00`).getDay())

/** Bands as rows, the month's days as columns: who is booked, held or away when */
export default function AvailabilityPage() {
  const navigate = useNavigate()
  const [offset, setOffset] = useState(0)
  const [wizard, setWizard] = useState<{ bandId: number; date: string } | null>(null)
  const { from, to, label } = monthRange(offset)
  const days = useMemo(() => daysBetween(from, to), [from, to])
  const today = localIsoDate()

  const bands = trpcReact.band.getListItems.useQuery()
  const events = trpcReact.dealMemo.listBetween.useQuery({ from, to })
  const appointments = trpcReact.appointment.listBetween.useQuery({ from, to })
  const bookings = trpcReact.externalBooking.listBetween.useQuery({ from, to })

  const cells = useMemo(
    () => buildOccupancy(days, events.data ?? [], appointments.data ?? [], bookings.data ?? []),
    [days, events.data, appointments.data, bookings.data]
  )
  const rows = [...(bands.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, uiLocale()))
  const clashes = [...cells.values()].filter((cell) => cell.clash).length

  return (
    <div className="flex h-full min-h-0 w-full flex-col p-6">
      <ListPageHeader
        title={t('Belegungsplan')}
        description={t(
          'Welche Band wann gebucht, angefragt oder verhindert ist. Ein Klick auf einen freien Tag legt dort ein Event an.'
        )}
      >
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setOffset(offset - 1)}
            aria-label={t('Voriger Monat')}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center font-medium" aria-live="polite">
            {label}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setOffset(offset + 1)}
            aria-label={t('Nächster Monat')}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {offset !== 0 && (
            <Button variant="ghost" onClick={() => setOffset(0)}>
              {t('Heute')}
            </Button>
          )}
        </div>
      </ListPageHeader>

      <Tip id="availability" className="mb-4" />

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {(Object.keys(KIND_LABEL) as OccupancyKind[]).map((kind) => (
          <span key={kind} className="flex items-center gap-1.5">
            <span className={cn('h-3 w-3 rounded-sm border', KIND_CLASS[kind])} aria-hidden />
            {KIND_LABEL[kind]}
          </span>
        ))}
        {clashes > 0 && (
          <span className="font-medium text-destructive">
            {t('{{count}} doppelt belegte Tage', { count: clashes })}
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-background">
            <tr>
              <th className="sticky left-0 z-20 min-w-40 border-b bg-background px-3 py-2 text-left font-medium">
                {t('Band')}
              </th>
              {days.map((day) => (
                <th
                  key={day}
                  scope="col"
                  className={cn(
                    'w-7 min-w-7 border-b px-0 py-1 text-center font-normal tabular-nums',
                    isWeekend(day) && 'bg-muted/60',
                    day === today && 'font-semibold text-primary'
                  )}
                >
                  <div className="text-[10px] uppercase text-muted-foreground">
                    {new Date(`${day}T00:00:00`).toLocaleDateString(uiLocale(), {
                      weekday: 'narrow'
                    })}
                  </div>
                  {Number(day.slice(8))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((band) => (
              <tr key={band.id} className="group">
                <th
                  scope="row"
                  className="sticky left-0 z-10 truncate border-b bg-background px-3 py-1.5 text-left font-medium group-hover:bg-muted"
                >
                  {band.name}
                </th>
                {days.map((day) => {
                  const cell = cells.get(`${band.id}:${day}`)
                  const title = cell
                    ? cell.entries.map((e) => `${KIND_LABEL[e.kind]}: ${e.label}`).join('\n')
                    : t('{{band}} am {{date}} frei – Event anlegen', {
                        band: band.name,
                        date: new Date(`${day}T00:00:00`).toLocaleDateString(uiLocale())
                      })
                  const eventId = cell?.entries.find((e) => e.eventId)?.eventId
                  return (
                    <td
                      key={day}
                      className={cn(
                        'h-8 border-b border-l p-0.5',
                        isWeekend(day) && 'bg-muted/40',
                        day === today && 'bg-primary/5'
                      )}
                    >
                      <button
                        type="button"
                        title={title}
                        aria-label={title}
                        onClick={() =>
                          eventId
                            ? void navigate({
                                to: '/events/$eventId',
                                params: { eventId: String(eventId) }
                              })
                            : setWizard({ bandId: band.id, date: day })
                        }
                        className={cn(
                          'flex h-full w-full items-center justify-center rounded-sm text-[10px] font-medium',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          cell ? KIND_CLASS[cell.kind] : 'hover:bg-muted',
                          cell?.clash && 'ring-2 ring-destructive ring-offset-1'
                        )}
                      >
                        {cell && cell.entries.length > 1 ? cell.entries.length : ''}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
            {rows.length === 0 && !bands.isLoading && (
              <tr>
                <td colSpan={days.length + 1} className="p-8 text-center text-muted-foreground">
                  {t('Noch keine Bands angelegt.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {wizard && (
        <CreateEventWizard
          isOpen
          onClose={() => setWizard(null)}
          onSuccess={(memo) => {
            setWizard(null)
            void navigate({ to: '/events/$eventId', params: { eventId: String(memo.id) } })
          }}
          initialDate={wizard.date}
          prefill={{ bandId: wizard.bandId, date: wizard.date }}
        />
      )}
    </div>
  )
}
