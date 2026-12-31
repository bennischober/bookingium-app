import { useEffect, useMemo, useState } from 'react'
import {
  addMonths,
  addWeeks,
  differenceInCalendarWeeks,
  endOfMonth,
  endOfWeek,
  format,
  getISOWeek,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek
} from 'date-fns'
import { de, enGB } from 'date-fns/locale'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CreateEventWizard } from '@/components/forms/CreateEventWizard'
import { FollowUpDialog } from '@/components/follow-ups/FollowUpDialog'
import { FollowUpList } from '@/components/follow-ups/FollowUpList'
import { AppointmentDialog } from '@/components/appointments/AppointmentDialog'
import { AppointmentList } from '@/components/appointments/AppointmentList'
import { appointmentsByDay } from '@/components/appointments/appointmentDays'
import { AgencyBookingList } from '@/components/agency/AgencyBookingList'
import { SubscribedEntryList } from '@/components/calendar/SubscribedEntryList'
import { subscribedByDay } from '@/components/calendar/subscribedDays'
import { CalendarGrid, GridLegend, type GridEntry } from '@/components/calendar/CalendarGrid'
import { PlanEntryList } from '@/components/calendar/PlanEntryList'
import { openPlanEntry } from '@/components/calendar/openPlanEntry'
import { CalendarFilterBar } from '@/components/calendar/CalendarFilterBar'
import {
  filterAgencyBookings,
  filterEvents,
  filterPlan,
  filterSubscribed,
  parseCalendarFilter,
  showsSource,
  type CalendarFilter
} from '@/components/calendar/calendarFilter'
import { cn } from '@/lib/utils'
import { trpcReact } from '@/lib/trpc'
import type { FollowUpDto } from '../../../main/api/schemas/followUp.schema'
import { STATUS_STYLES, statusText } from '@/components/event-hub/constants'
import { getLanguage, t } from '../../../main/i18n/translate'

// #254: day and month names and the date pattern in the UI language
const DATE_LOCALE = getLanguage() === 'en' ? enGB : de
const DATE_PATTERN = t('dd.MM.yyyy')
const MONDAY = { weekStartsOn: 1 } as const

// The chosen calendars, artists and tours stay until changed, also after a restart
const FILTER_KEY = 'calendar.filter'

function storedFilter(): CalendarFilter {
  try {
    return parseCalendarFilter(localStorage.getItem(FILTER_KEY))
  } catch {
    return parseCalendarFilter(null)
  }
}

export default function CalendarPage() {
  const navigate = useNavigate()
  const [selectedDate, setSelectedDate] = useState<Date>(new Date())
  const [calendarMonth, setCalendarMonth] = useState<Date>(startOfMonth(new Date()))
  const [viewMode, setViewMode] = useState<'week' | 'month' | 'list'>('month')
  const [wizardOpen, setWizardOpen] = useState(false)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [appointmentOpen, setAppointmentOpen] = useState(false)
  const [filter, setFilterState] = useState<CalendarFilter>(storedFilter)
  const setFilter = (next: CalendarFilter) => {
    setFilterState(next)
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify(next))
    } catch {
      // Storage full or off: the filter still applies until the page closes
    }
  }

  // #71: an appointment's reminder opens the calendar on its day (?day=); taken over once, then
  // dropped from the URL, so the same day can be asked for again
  const { day: requestedDay } = useSearch({ strict: false }) as { day?: string }
  // Taken over while rendering (React's "adjust state on a prop change"), not in an effect
  const [takenDay, setTakenDay] = useState<string>()
  if (requestedDay !== takenDay) {
    setTakenDay(requestedDay)
    const date = requestedDay ? parseISO(requestedDay) : null
    if (date && !Number.isNaN(date.getTime())) {
      setSelectedDate(date)
      setCalendarMonth(startOfMonth(date))
    }
  }
  useEffect(() => {
    if (requestedDay) void navigate({ to: '/calendar', search: {}, replace: true })
  }, [requestedDay, navigate])

  // The weeks of the month, with the days of its neighbours that fill the first and last one
  const grid = useMemo(() => {
    const first = startOfWeek(calendarMonth, MONDAY)
    const last = endOfWeek(endOfMonth(calendarMonth), MONDAY)
    return {
      first,
      weeks: differenceInCalendarWeeks(last, first, MONDAY) + 1,
      range: { from: format(first, 'yyyy-MM-dd'), to: format(last, 'yyyy-MM-dd') }
    }
  }, [calendarMonth])
  const range = grid.range

  const selectDay = (date: Date) => {
    setSelectedDate(date)
    if (!isSameMonth(date, calendarMonth)) setCalendarMonth(startOfMonth(date))
  }
  /** A month (or a week) back or on; the selected day comes along, so its panel fits the view */
  const page = (step: 1 | -1) => {
    if (viewMode === 'week') return selectDay(addWeeks(selectedDate, step))
    const month = addMonths(calendarMonth, step)
    const today = new Date()
    selectDay(isSameMonth(month, today) ? today : month)
  }

  // Every event on the days shown (the paged list would stop at 100)
  const events = trpcReact.dealMemo.listBetween.useQuery(range, { keepPreviousData: true })

  // #52: open follow-ups (Wiedervorlagen) on their due day, next to the events
  const followUps = trpcReact.followUp.listOpen.useQuery()
  const followUpsByDay = useMemo(() => {
    const byDay = new Map<string, FollowUpDto[]>()
    if (!showsSource(filter, 'followUps')) return byDay
    for (const followUp of followUps.data ?? []) {
      byDay.set(followUp.dueDate, [...(byDay.get(followUp.dueDate) ?? []), followUp])
    }
    return byDay
  }, [followUps.data, filter])

  const eventData = events.data
  const eventsOnDay = useMemo(() => {
    const byDay = new Map<string, NonNullable<typeof eventData>>()
    for (const event of filterEvents(eventData ?? [], filter)) {
      byDay.set(event.date, [...(byDay.get(event.date) ?? []), event])
    }
    return byDay
  }, [eventData, filter])

  // What is due for a show, and the dates of releases and marketing measures
  const plan = trpcReact.calendar.planBetween.useQuery(range, { keepPreviousData: true })
  const planData = plan.data
  const planOnDay = useMemo(() => {
    const byDay = new Map<string, NonNullable<typeof planData>>()
    for (const entry of filterPlan(planData ?? [], filter)) {
      byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry])
    }
    return byDay
  }, [planData, filter])

  const appointments = trpcReact.appointment.listBetween.useQuery(range, {
    keepPreviousData: true
  })
  const appointmentsOnDay = useMemo(
    () =>
      appointmentsByDay(
        showsSource(filter, 'appointments') ? (appointments.data ?? []) : [],
        range.from,
        range.to
      ),
    [appointments.data, range, filter]
  )

  // #103: shows other agencies booked, on the same days - read-only, cancelled ones struck through
  const agencyBookings = trpcReact.externalBooking.listBetween.useQuery(range, {
    keepPreviousData: true
  })
  const agencyData = agencyBookings.data
  const agencyOnDay = useMemo(() => {
    const byDay = new Map<string, NonNullable<typeof agencyData>>()
    for (const booking of filterAgencyBookings(agencyData ?? [], filter)) {
      byDay.set(booking.date, [...(byDay.get(booking.date) ?? []), booking])
    }
    return byDay
  }, [agencyData, filter])

  // #53: entries of subscribed calendars (read-only); refreshed in the background every half
  // hour, so the page asks again now and then
  const subscribed = trpcReact.calendar.subscribedBetween.useQuery(range, {
    keepPreviousData: true,
    refetchInterval: 2 * 60_000
  })
  const subscribedOnDay = useMemo(
    () => subscribedByDay(filterSubscribed(subscribed.data ?? [], filter), range.from, range.to),
    [subscribed.data, range, filter]
  )

  /** Everything on a day */
  const onDay = (dayKey: string) => ({
    dayKey,
    events: eventsOnDay.get(dayKey) ?? [],
    plan: planOnDay.get(dayKey) ?? [],
    followUps: followUpsByDay.get(dayKey) ?? [],
    appointments: appointmentsOnDay.get(dayKey) ?? [],
    agency: agencyOnDay.get(dayKey) ?? [],
    subscribed: subscribedOnDay.get(dayKey) ?? []
  })
  const dayKeys = [
    ...new Set(
      [eventsOnDay, planOnDay, followUpsByDay, appointmentsOnDay, agencyOnDay, subscribedOnDay]
        // Each map has other values; only the days count here
        .flatMap((byDay) => [...byDay.keys()])
    )
  ]
    .filter((dayKey) => dayKey >= range.from && dayKey <= range.to)
    .sort()

  const openEvent = (id: number) =>
    navigate({ to: '/events/$eventId', params: { eventId: String(id) } })

  const gridEntries = new Map(
    dayKeys.map((dayKey): [string, GridEntry[]] => {
      const day = onDay(dayKey)
      return [
        dayKey,
        [
          ...day.events.map(
            (event): GridEntry => ({
              key: `event:${event.id}`,
              kind: 'event',
              label: event.name,
              title: [event.name, event.bandName, event.venueName, statusText(event)]
                .filter(Boolean)
                .join(' · '),
              status: event.status,
              cancelled: event.status === 'cancelled',
              onOpen: () => void openEvent(event.id)
            })
          ),
          ...day.plan.map(
            (entry): GridEntry => ({
              key: entry.key,
              kind: entry.source,
              // Cut off in a narrow day, the show or release says more than what is due
              label:
                entry.target.type === 'band'
                  ? `${entry.title} · ${entry.detail}`
                  : `${entry.detail} · ${entry.title}`,
              title: `${entry.title} · ${entry.detail}`,
              onOpen: () => openPlanEntry(navigate, entry)
            })
          ),
          ...day.appointments.map((appointment): GridEntry => {
            const time = appointment.startDate === dayKey ? appointment.startTime : null
            const label = [time, appointment.title].filter(Boolean).join(' ')
            return {
              key: `appointment:${appointment.id}`,
              kind: 'appointment',
              label,
              title: label
            }
          }),
          ...day.agency.map((booking): GridEntry => {
            const label = [booking.bandName, booking.venueName || booking.city]
              .filter(Boolean)
              .join(' · ')
            return {
              key: `agency:${booking.id}`,
              kind: 'agency',
              label,
              title: label,
              cancelled: booking.status === 'cancelled'
            }
          }),
          ...day.followUps.map(
            (followUp): GridEntry => ({
              key: `follow-up:${followUp.id}`,
              kind: 'followUp',
              label: followUp.note,
              title: [followUp.note, followUp.record?.name].filter(Boolean).join(' · ')
            })
          ),
          ...day.subscribed.map((entry): GridEntry => {
            const time = entry.startDate === dayKey ? entry.startTime : null
            const label = [time, entry.title].filter(Boolean).join(' ')
            return {
              key: `subscribed:${entry.key}`,
              kind: 'subscribed',
              label,
              title: `${label} · ${entry.subscriptionName}`,
              cancelled: entry.cancelled
            }
          })
        ]
      ]
    })
  )

  // The list is the month alone, without the neighbours' days the grid fills up with
  const monthKey = format(calendarMonth, 'yyyy-MM')
  const agenda = dayKeys.filter((dayKey) => dayKey.startsWith(monthKey)).map(onDay)
  const week = startOfWeek(selectedDate, MONDAY)
  const kindsShown = new Set([...gridEntries.values()].flat().map((entry) => entry.kind))

  const selectedKey = format(selectedDate, 'yyyy-MM-dd')
  const selectedDay = onDay(selectedKey)

  return (
    <div className="flex flex-col w-full h-full p-6 gap-6">
      <div>
        <h1 className="text-2xl font-bold mb-2">{t('Kalender')}</h1>
        <p className="text-sm text-muted-foreground">
          {t(
            'Tag anklicken, um seine Events, Termine und Wiedervorlagen zu sehen oder dort etwas Neues anzulegen (Doppelklick legt direkt ein Event an).'
          )}
        </p>
      </div>

      <CalendarFilterBar filter={filter} onChange={setFilter} />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => selectDay(new Date())}>
              {t('Heute')}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={viewMode === 'week' ? t('Vorige Woche') : t('Voriger Monat')}
              onClick={() => page(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={viewMode === 'week' ? t('Nächste Woche') : t('Nächster Monat')}
              onClick={() => page(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <h2 className="text-lg font-semibold" aria-live="polite">
              {viewMode === 'week'
                ? `${t('KW {{week}}', { week: getISOWeek(week) })} · ${format(week, DATE_PATTERN)} – ${format(endOfWeek(week, MONDAY), DATE_PATTERN)}`
                : format(calendarMonth, 'LLLL yyyy', { locale: DATE_LOCALE })}
            </h2>
            <Tabs
              className="ml-auto"
              value={viewMode}
              onValueChange={(value) => setViewMode(value as typeof viewMode)}
            >
              <TabsList>
                <TabsTrigger value="month">{t('Monat')}</TabsTrigger>
                <TabsTrigger value="week">{t('Woche')}</TabsTrigger>
                <TabsTrigger value="list">{t('Liste')}</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {viewMode === 'list' ? (
            <Card>
              <CardContent className="pt-6">
                {events.isLoading ? (
                  <p className="text-sm text-muted-foreground">{t('Events werden geladen…')}</p>
                ) : agenda.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('Keine Einträge in diesem Monat für diese Auswahl.')}
                  </p>
                ) : (
                  <div className="space-y-5">
                    {agenda.map((group) => {
                      const isSelected = group.dayKey === selectedKey
                      return (
                        <section key={group.dayKey} className="space-y-3">
                          <button
                            type="button"
                            onClick={() => selectDay(parseISO(group.dayKey))}
                            className={cn(
                              'text-sm font-semibold hover:underline',
                              isSelected ? 'text-foreground' : 'text-muted-foreground'
                            )}
                          >
                            {format(parseISO(group.dayKey), t('EEEE, dd. MMMM yyyy'), {
                              locale: DATE_LOCALE
                            })}
                            {isSelected && t(' · ausgewählt')}
                          </button>

                          <div className="space-y-3">
                            {group.events.map((event) => (
                              <button
                                key={event.id}
                                type="button"
                                onClick={() => openEvent(event.id)}
                                className={cn(
                                  'w-full rounded-lg border p-4 text-left hover:bg-muted/50',
                                  isSelected && 'border-primary/50'
                                )}
                              >
                                <div className="space-y-1">
                                  <p className="font-medium">{event.name}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {event.bandName} {event.venueName ? `@ ${event.venueName}` : ''}
                                  </p>
                                  <Badge
                                    variant="outline"
                                    className={STATUS_STYLES[event.status] ?? ''}
                                  >
                                    {statusText(event)}
                                  </Badge>
                                </div>
                              </button>
                            ))}
                            {group.plan.length > 0 && (
                              <div className="rounded-lg border px-4 py-3">
                                <PlanEntryList entries={group.plan} />
                              </div>
                            )}
                            {group.agency.length > 0 && (
                              <div className="rounded-lg border border-teal-200 bg-teal-50/60 px-4 py-3 dark:border-teal-900/60 dark:bg-teal-950/20">
                                <AgencyBookingList bookings={group.agency} />
                              </div>
                            )}
                            {group.appointments.length > 0 && (
                              <div className="rounded-lg border border-sky-200 bg-sky-50/60 px-4 py-3 dark:border-sky-900/60 dark:bg-sky-950/20">
                                <AppointmentList
                                  appointments={group.appointments}
                                  day={group.dayKey}
                                />
                              </div>
                            )}
                            {group.subscribed.length > 0 && (
                              <div className="rounded-lg border border-violet-200 bg-violet-50/50 px-4 py-3 dark:border-violet-900/60 dark:bg-violet-950/20">
                                <SubscribedEntryList
                                  entries={group.subscribed}
                                  day={group.dayKey}
                                />
                              </div>
                            )}
                            {group.followUps.length > 0 && (
                              <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/20">
                                <FollowUpList followUps={group.followUps} showRecord />
                              </div>
                            )}
                          </div>
                        </section>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              <CalendarGrid
                first={viewMode === 'week' ? week : grid.first}
                weeks={viewMode === 'week' ? 1 : grid.weeks}
                month={viewMode === 'week' ? null : calendarMonth}
                selected={selectedDate}
                entries={gridEntries}
                maxPerDay={viewMode === 'week' ? 20 : 4}
                locale={DATE_LOCALE}
                onSelect={selectDay}
                onCreate={(date) => {
                  selectDay(date)
                  setWizardOpen(true)
                }}
                onWeek={(monday) => {
                  selectDay(monday)
                  setViewMode('week')
                }}
              />
              <GridLegend kinds={kindsShown} />
            </>
          )}
        </div>

        <Card>
          <CardContent className="pt-6">
            {/* The selected day: its events and a quick create */}
            <div className="space-y-3" data-testid="selected-day">
              <div className="space-y-3">
                <p className="font-medium">
                  {format(selectedDate, t('EEEE, dd.MM.yyyy'), { locale: DATE_LOCALE })}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {t('KW {{week}}', { week: getISOWeek(selectedDate) })}
                  </span>
                </p>
                {/* "+" as text like the other create buttons: the thin Plus icon
                    sat visibly higher than the text in this font */}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setFollowUpOpen(true)}>
                    {t('+ Wiedervorlage')}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setAppointmentOpen(true)}>
                    {t('+ Termin')}
                  </Button>
                  <Button size="sm" onClick={() => setWizardOpen(true)}>
                    {t('+ Event anlegen')}
                  </Button>
                </div>
              </div>
              {selectedDay.events.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('Keine Events an diesem Tag.')}</p>
              ) : (
                <div className="space-y-2">
                  {selectedDay.events.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => openEvent(event.id)}
                      className="w-full rounded-md border px-3 py-2 text-left hover:bg-muted"
                    >
                      <p className="text-sm font-medium">{event.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {event.bandName} {event.venueName ? `@ ${event.venueName}` : ''}
                      </p>
                    </button>
                  ))}
                </div>
              )}
              {selectedDay.plan.length > 0 && (
                <section
                  aria-label={t('Fristen, Releases und Marketing an diesem Tag')}
                  className="space-y-2 pt-1"
                >
                  <h3 className="text-xs font-medium text-muted-foreground">
                    {t('Fristen, Releases und Marketing')}
                  </h3>
                  <PlanEntryList entries={selectedDay.plan} />
                </section>
              )}
              {selectedDay.agency.length > 0 && (
                <section
                  aria-label={t('Agenturbuchungen an diesem Tag')}
                  className="space-y-2 pt-1"
                >
                  <h3 className="text-xs font-medium text-muted-foreground">
                    {t('Agenturbuchungen')}
                  </h3>
                  <AgencyBookingList bookings={selectedDay.agency} />
                </section>
              )}
              {selectedDay.subscribed.length > 0 && (
                <section
                  aria-label={t('Abonnierte Kalender an diesem Tag')}
                  className="space-y-2 pt-1"
                >
                  <h3 className="text-xs font-medium text-muted-foreground">
                    {t('Abonnierte Kalender')}
                  </h3>
                  <SubscribedEntryList entries={selectedDay.subscribed} day={selectedKey} />
                </section>
              )}
              {selectedDay.appointments.length > 0 && (
                <section aria-label={t('Termine an diesem Tag')} className="space-y-2 pt-1">
                  <h3 className="text-xs font-medium text-muted-foreground">{t('Termine')}</h3>
                  <AppointmentList appointments={selectedDay.appointments} day={selectedKey} />
                </section>
              )}
              {selectedDay.followUps.length > 0 && (
                <section aria-label={t('Wiedervorlagen an diesem Tag')} className="space-y-2 pt-1">
                  <h3 className="text-xs font-medium text-muted-foreground">
                    {t('Wiedervorlagen')}
                  </h3>
                  <FollowUpList followUps={selectedDay.followUps} showRecord />
                </section>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <CreateEventWizard
        isOpen={wizardOpen}
        initialDate={selectedKey}
        onClose={() => setWizardOpen(false)}
        onSuccess={(memo) => {
          setWizardOpen(false)
          openEvent(memo.id)
        }}
      />
      <FollowUpDialog
        open={followUpOpen}
        onOpenChange={setFollowUpOpen}
        initialDueDate={selectedKey}
      />
      <AppointmentDialog
        open={appointmentOpen}
        onOpenChange={setAppointmentOpen}
        initialDate={selectedKey}
      />
    </div>
  )
}
