import { useState } from 'react'
import { CheckCircle2, ChevronDown, Circle, CircleAlert, Diamond, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FollowUpDialog } from '@/components/follow-ups/FollowUpDialog'
import { localIsoDate } from '@/lib/followUps'
import { cn, formatShortDate } from '@/lib/utils'
import type { FollowUpRecord } from '../../../../main/api/schemas/followUp.schema'
import { t } from '../../../../main/i18n/translate'
import {
  shownItems,
  timelineScale,
  timelineState,
  type TimelineItem,
  type TimelineState
} from './timelineItems'

const OPEN_KEY = 'timeline.open'

const STATE: Record<
  TimelineState,
  { icon: typeof Circle; label: string; text: string; mark: string; bar: string }
> = {
  open: {
    icon: Circle,
    label: t('offen'),
    text: 'text-muted-foreground',
    mark: 'border-2 border-primary bg-background',
    bar: 'bg-primary/30'
  },
  overdue: {
    icon: CircleAlert,
    label: t('überfällig'),
    text: 'text-red-600 dark:text-red-400',
    mark: 'bg-red-600 dark:bg-red-500',
    bar: 'bg-red-500/30'
  },
  done: {
    icon: CheckCircle2,
    label: t('erledigt'),
    text: 'text-green-700 dark:text-green-400',
    mark: 'bg-green-600 dark:bg-green-500',
    bar: 'bg-green-600/30'
  },
  day: {
    icon: Diamond,
    label: t('Termin'),
    text: 'text-foreground',
    mark: 'rotate-45 rounded-[2px] bg-foreground',
    bar: 'bg-foreground/20'
  }
}

/** The label, the picture and the date; the header and every row use the same columns */
const COLUMNS =
  'grid grid-cols-[minmax(8rem,14rem)_minmax(0,1fr)_7rem] items-center gap-x-3 px-3 text-sm'

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== 'false'
  } catch {
    return true
  }
}

/**
 * "Zeitplan": what has to be done by when, one row each on a common time line with today marked.
 * Folds to one line, and stays folded on every page until opened again.
 */
export function Timeline({
  items,
  record,
  onOpenTab,
  min = 1
}: {
  items: TimelineItem[]
  /** "+ Punkt" adds a follow-up here: an own date on the time line */
  record?: FollowUpRecord & { name: string }
  onOpenTab?: (tab: string) => void
  /** Fewer dates than this are no time line */
  min?: number
}) {
  const [open, setOpen] = useState(readOpen)
  const [all, setAll] = useState(false)
  const [adding, setAdding] = useState(false)
  if (items.length < min) return null

  const today = localIsoDate()
  const rows = shownItems(items, all ? items.length : undefined)
  const scale = timelineScale(rows, today)
  const overdue = items.filter((item) => timelineState(item, today) === 'overdue').length
  const next = shownItems(items, items.length).find(
    (item) => item.state !== 'done' && !item.waiting && item.date >= today
  )

  const toggle = () => {
    setOpen(!open)
    try {
      localStorage.setItem(OPEN_KEY, String(!open))
    } catch {
      // Storage full or off: it folds until the page closes
    }
  }

  return (
    <section aria-label={t('Zeitplan')} className="rounded-lg border">
      <div className="flex items-center justify-between gap-3 px-3 py-1.5">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left text-sm"
        >
          <ChevronDown
            className={cn('h-4 w-4 shrink-0 text-muted-foreground', !open && '-rotate-90')}
          />
          <span className="font-semibold">{t('Zeitplan')}</span>
          <span className="truncate text-muted-foreground">
            {[
              overdue > 0 && t('{{count}} überfällig', { count: overdue }),
              next &&
                t('als Nächstes: {{label}}, {{date}}', {
                  label: next.label,
                  date: formatShortDate(next.date)
                })
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </button>
        {record && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 text-xs"
            title={t('Eigenen Punkt mit Datum eintragen (wird eine Wiedervorlage)')}
            onClick={() => setAdding(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            {t('Punkt')}
          </Button>
        )}
      </div>

      {open && (
        <div className="border-t pb-2">
          <div className={cn(COLUMNS, 'py-1.5 text-xs text-muted-foreground')} aria-hidden>
            <span />
            <div className="relative h-4">
              {scale.ticks.map((tick) => (
                <span
                  key={tick.key}
                  className="absolute whitespace-nowrap pl-1"
                  style={{ left: `${tick.at}%` }}
                >
                  {tick.label}
                </span>
              ))}
            </div>
            <span />
          </div>
          <ul>
            {rows.map((item) => {
              const state = timelineState(item, today)
              const style = STATE[state]
              const Icon = style.icon
              const body = (
                <>
                  <span className="flex min-w-0 items-center gap-2" title={item.label}>
                    <Icon className={cn('h-3.5 w-3.5 shrink-0', style.text)} aria-hidden />
                    <span
                      className={cn(
                        'truncate',
                        state === 'day' && 'font-semibold',
                        state === 'done' && 'text-muted-foreground'
                      )}
                    >
                      {item.label}
                    </span>
                    <span className="sr-only">({style.label})</span>
                  </span>
                  <span className="relative h-7" aria-hidden>
                    {scale.ticks.map((tick) => (
                      <span
                        key={tick.key}
                        className="absolute inset-y-0 w-px bg-border/70"
                        style={{ left: `${tick.at}%` }}
                      />
                    ))}
                    {scale.today !== null && (
                      <span
                        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary/60"
                        style={{ left: `${scale.today}%` }}
                      />
                    )}
                    {item.start && (
                      <span
                        className={cn('absolute top-1/2 h-2 -translate-y-1/2 rounded-l', style.bar)}
                        style={{
                          left: `${scale.at(item.start)}%`,
                          width: `${scale.at(item.date) - scale.at(item.start)}%`
                        }}
                      />
                    )}
                    <span
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                      style={{ left: `${scale.at(item.date)}%` }}
                    >
                      <span
                        className={cn(
                          'block size-2.5 rounded-full ring-2 ring-background',
                          style.mark
                        )}
                      />
                    </span>
                  </span>
                  <span className={cn('text-right text-xs tabular-nums', style.text)}>
                    {item.waiting
                      ? t('seit {{date}}', { date: formatShortDate(item.start ?? item.date) })
                      : formatShortDate(item.date)}
                  </span>
                </>
              )
              return (
                <li key={item.key}>
                  {item.tab && onOpenTab ? (
                    <button
                      type="button"
                      className={cn(COLUMNS, 'w-full text-left hover:bg-muted/50')}
                      onClick={() => onOpenTab(item.tab as string)}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className={COLUMNS}>{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
          {scale.today !== null && (
            <div className={cn(COLUMNS, 'text-xs')} aria-hidden>
              <span />
              <div className="relative h-4">
                <span
                  className="absolute -translate-x-1/2 font-medium text-primary"
                  style={{ left: `${Math.min(Math.max(scale.today, 4), 96)}%` }}
                >
                  {t('Heute')}
                </span>
              </div>
              <span />
            </div>
          )}
          {(all || rows.length < items.length) && (
            <Button
              variant="link"
              size="sm"
              className="h-auto px-3 py-1 text-xs"
              onClick={() => setAll(!all)}
            >
              {all ? t('Weniger anzeigen') : t('Alle {{count}} anzeigen', { count: items.length })}
            </Button>
          )}
        </div>
      )}
      {record && <FollowUpDialog open={adding} onOpenChange={setAdding} record={record} />}
    </section>
  )
}
