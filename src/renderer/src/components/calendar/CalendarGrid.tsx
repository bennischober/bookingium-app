import { useRef, type KeyboardEvent } from 'react'
import { addDays, format, getISOWeek, isSameMonth } from 'date-fns'
import type { Locale } from 'date-fns'
import { Bell, Building2, Clock, Disc3, Flag, Rss, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STATUS_STYLES } from '@/components/event-hub/constants'
import { t } from '../../../../main/i18n/translate'

/** What an entry is, in the order a day lists them */
export type GridKind =
  | 'event'
  | 'planning'
  | 'deadlines'
  | 'appointment'
  | 'agency'
  | 'followUp'
  | 'subscribed'

export type GridEntry = {
  key: string
  kind: GridKind
  label: string
  /** The whole text on hover */
  title: string
  /** An event's status colours its entry */
  status?: string
  cancelled?: boolean
  /** Opens the entry; without it a click selects the day, whose panel shows it in full */
  onOpen?: () => void
}

const KINDS: Record<
  Exclude<GridKind, 'event'>,
  { icon: LucideIcon; color: string; name: string }
> = {
  planning: {
    icon: Disc3,
    color: 'text-pink-600 dark:text-pink-400',
    name: t('Releases & Marketing')
  },
  deadlines: { icon: Flag, color: 'text-red-600 dark:text-red-400', name: t('Fristen') },
  appointment: { icon: Clock, color: 'text-sky-600 dark:text-sky-400', name: t('Termine') },
  agency: {
    icon: Building2,
    color: 'text-teal-600 dark:text-teal-400',
    name: t('Agenturbuchungen')
  },
  followUp: {
    icon: Bell,
    color: 'text-amber-600 dark:text-amber-400',
    name: t('Wiedervorlagen')
  },
  subscribed: {
    icon: Rss,
    color: 'text-violet-600 dark:text-violet-400',
    name: t('Abonnierte Kalender')
  }
}

/** What the icons mean; only those on the days shown */
export function GridLegend({ kinds }: { kinds: ReadonlySet<GridKind> }) {
  const shown = (Object.keys(KINDS) as Array<keyof typeof KINDS>).filter((kind) => kinds.has(kind))
  if (shown.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-3 text-xs text-muted-foreground">
      {shown.map((kind) => {
        const { icon: Icon, color, name } = KINDS[kind]
        return (
          <li key={kind} className="flex items-center gap-1.5">
            <Icon className={cn('h-3 w-3', color)} aria-hidden />
            {name}
          </li>
        )
      })}
    </ul>
  )
}

const iso = (date: Date): string => format(date, 'yyyy-MM-dd')

/** Weeks as rows with their number, each day with its entries */
export function CalendarGrid({
  first,
  weeks,
  month,
  selected,
  entries,
  maxPerDay,
  locale,
  onSelect,
  onCreate,
  onWeek
}: {
  /** The first Monday shown */
  first: Date
  weeks: number
  /** Days of other months are dimmed; null: none are */
  month: Date | null
  selected: Date
  entries: ReadonlyMap<string, GridEntry[]>
  maxPerDay: number
  locale: Locale
  onSelect: (date: Date) => void
  /** A double click on a day */
  onCreate: (date: Date) => void
  /** A click on a week's number */
  onWeek: (monday: Date) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const today = iso(new Date())
  const selectedKey = iso(selected)

  // The days are one stop for Tab; the arrow keys go from day to day
  const onKeyDown = (event: KeyboardEvent, date: Date) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    const next = addDays(date, step)
    onSelect(next)
    // After the page has drawn the day, which may be in another month
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLElement>(`[data-day="${iso(next)}"]`)?.focus()
    )
  }

  return (
    <div ref={root} className="overflow-x-auto">
      <div className="min-w-[40rem] overflow-hidden rounded-lg border">
        <div className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] border-b bg-muted/50 text-xs font-medium text-muted-foreground">
          <span className="py-2 text-center">{t('KW')}</span>
          {Array.from({ length: 7 }, (_, day) => (
            <span key={day} className="border-l px-2 py-2">
              {format(addDays(first, day), 'EEEEEE', { locale })}
            </span>
          ))}
        </div>
        {Array.from({ length: weeks }, (_, week) => {
          const monday = addDays(first, week * 7)
          const number = getISOWeek(monday)
          return (
            <div
              key={iso(monday)}
              className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] border-b last:border-b-0"
            >
              <button
                type="button"
                onClick={() => onWeek(monday)}
                aria-label={t('KW {{week}}', { week: number })}
                title={t('Woche anzeigen')}
                className="bg-muted/30 pt-2 text-xs font-medium tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <span className="flex h-full justify-center">{number}</span>
              </button>
              {Array.from({ length: 7 }, (_, index) => {
                const date = addDays(monday, index)
                const key = iso(date)
                const list = entries.get(key) ?? []
                // "+1 more" takes the room of the entry it hides
                const shown = list.length > maxPerDay ? list.slice(0, maxPerDay - 1) : list
                const outside = month !== null && !isSameMonth(date, month)
                return (
                  <div
                    key={key}
                    onClick={() => onSelect(date)}
                    onDoubleClick={() => onCreate(date)}
                    className={cn(
                      'min-w-0 cursor-pointer space-y-0.5 border-l p-1 hover:bg-muted/40',
                      month === null ? 'min-h-80' : 'min-h-28',
                      index > 4 && 'bg-muted/25',
                      key === selectedKey && 'bg-primary/5 ring-1 ring-inset ring-primary'
                    )}
                  >
                    <button
                      type="button"
                      data-day={key}
                      tabIndex={key === selectedKey ? 0 : -1}
                      aria-pressed={key === selectedKey}
                      aria-current={key === today ? 'date' : undefined}
                      aria-label={format(date, t('EEEE, dd. MMMM yyyy'), { locale })}
                      onKeyDown={(event) => onKeyDown(event, date)}
                      className={cn(
                        'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-medium tabular-nums',
                        outside && 'text-muted-foreground/60',
                        key === today && 'bg-primary font-semibold text-primary-foreground'
                      )}
                    >
                      {format(date, 'd')}
                    </button>
                    {shown.map((entry) => (
                      <Entry key={entry.key} entry={entry} dimmed={outside} />
                    ))}
                    {shown.length < list.length && (
                      <span className="block px-1 text-xs text-muted-foreground">
                        {t('+{{count}} weitere', { count: list.length - shown.length })}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Entry({ entry, dimmed }: { entry: GridEntry; dimmed: boolean }) {
  const kind = entry.kind === 'event' ? null : KINDS[entry.kind]
  const Icon = kind?.icon
  const className = cn(
    'flex w-full min-w-0 items-center gap-1 rounded px-1 py-0.5 text-left text-xs leading-4',
    entry.kind === 'event' && ['border font-medium', STATUS_STYLES[entry.status ?? 'pending']],
    entry.cancelled && 'line-through',
    dimmed && 'opacity-60'
  )
  const body = (
    <>
      {Icon && <Icon className={cn('h-3 w-3 shrink-0', kind?.color)} aria-hidden />}
      <span className="truncate">{entry.label}</span>
    </>
  )
  // Without a target the click goes through to the day
  if (!entry.onOpen)
    return (
      <span className={className} title={entry.title}>
        {body}
      </span>
    )
  return (
    <button
      type="button"
      title={entry.title}
      className={cn(className, 'hover:brightness-95 dark:hover:brightness-125')}
      onClick={(event) => {
        event.stopPropagation()
        entry.onOpen?.()
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {body}
    </button>
  )
}
