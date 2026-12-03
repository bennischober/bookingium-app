import { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { EmptyState } from '@/components/load-states'
import type { ActDto, ProductionDto } from '../../../../main/api/schemas/production.schema'
import { ActDialog } from './ActDialog'
import { dayName } from './productionFormat'
import { clock, daysOf, hourRange, overlapping, placedActs } from './timetable'
import { t } from '../../../../main/i18n/translate'

const HOUR_PX = 64

/** Stage name typed in place: Enter saves, Escape leaves it */
function StageName({
  productionId,
  stage
}: {
  productionId: number
  stage?: { id: number; name: string }
}) {
  const utils = trpcReact.useUtils()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(stage?.name ?? '')
  const save = trpcReact.production.saveStage.useMutation({
    onSuccess: () => {
      setEditing(false)
      if (!stage) setName('')
      void utils.production.get.invalidate()
    },
    onError: (error) => toast.error(t('Bühne nicht gespeichert'), { description: error.message })
  })
  const remove = trpcReact.production.deleteStage.useMutation({
    onSuccess: () => void utils.production.get.invalidate()
  })
  if (!stage && !editing) {
    return (
      <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
        <Plus className="h-4 w-4" />
        {t('Bühne')}
      </Button>
    )
  }
  if (editing) {
    return (
      <Input
        autoFocus
        className="h-8"
        value={name}
        aria-label={t('Name der Bühne')}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && name.trim())
            save.mutate({ id: stage?.id, productionId, name })
          if (event.key === 'Escape') setEditing(false)
        }}
      />
    )
  }
  return (
    <div className="group flex items-center justify-between gap-1">
      <span className="truncate font-medium">{stage?.name}</span>
      <span className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={t('Bühne umbenennen')}
          onClick={() => setEditing(true)}
        >
          <Pencil className="h-3 w-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={t('Bühne löschen')}
          onClick={() => stage && remove.mutate({ id: stage.id })}
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </span>
    </div>
  )
}

/**
 * The line-up as a timetable: one column per stage, the sets of the chosen day as blocks.
 * Two sets overlapping on one stage are marked; acts without stage or time wait above.
 */
export function TimetableTab({ production }: { production: ProductionDto }) {
  const days = daysOf(production.startDate, production.endDate)
  const [day, setDay] = useState(days[0])
  const [editing, setEditing] = useState<ActDto | null>(null)
  const [adding, setAdding] = useState(false)

  const placed = placedActs(production.acts, day)
  const clashes = overlapping(placed)
  const { from, to } = hourRange(placed)
  const hours = Array.from({ length: to - from }, (_, index) => from + index)
  const waiting = production.acts.filter(
    (act) => act.date === day && !placed.some((entry) => entry.eventId === act.eventId)
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {days.length > 1 ? (
          <ToggleGroup
            type="single"
            variant="outline"
            value={day}
            onValueChange={(value) => value && setDay(value)}
            aria-label={t('Tag')}
          >
            {days.map((entry) => (
              <ToggleGroupItem key={entry} value={entry} className="px-3">
                {dayName(entry)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : (
          <p className="text-sm text-muted-foreground">{dayName(day)}</p>
        )}
        <div className="flex gap-2">
          <StageName productionId={production.id} />
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" />
            {t('Act hinzufügen')}
          </Button>
        </div>
      </div>

      {clashes.size > 0 && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {t('Sets überschneiden sich auf einer Bühne – rot markiert.')}
        </p>
      )}

      {waiting.length > 0 && (
        <div className="rounded-md border border-dashed p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {t('Noch nicht eingeplant')}
          </p>
          <div className="flex flex-wrap gap-2">
            {waiting.map((act) => (
              <Button
                key={act.eventId}
                variant="secondary"
                size="sm"
                onClick={() => setEditing(act)}
              >
                {act.bandName}
              </Button>
            ))}
          </div>
        </div>
      )}

      {production.stages.length === 0 ? (
        <EmptyState className="rounded-lg border px-4 py-8 text-center">
          {t('Noch keine Bühne. Lege oben rechts eine an.')}
        </EmptyState>
      ) : (
        <div className="overflow-auto rounded-md border">
          <div
            className="grid min-w-fit"
            style={{
              gridTemplateColumns: `4rem repeat(${production.stages.length}, minmax(11rem, 1fr))`
            }}
          >
            <div className="sticky top-0 z-20 border-b bg-muted" />
            {production.stages.map((stage) => (
              <div
                key={stage.id}
                className="sticky top-0 z-20 border-b border-l bg-muted px-2 py-2 text-sm"
              >
                <StageName productionId={production.id} stage={stage} />
              </div>
            ))}

            <div className="relative" style={{ height: hours.length * HOUR_PX }}>
              {hours.map((hour, index) => (
                <span
                  key={hour}
                  className="absolute right-2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground"
                  style={{ top: index * HOUR_PX }}
                >
                  {index > 0 && clock(hour * 60)}
                </span>
              ))}
            </div>
            {production.stages.map((stage) => (
              <div
                key={stage.id}
                className="relative border-l"
                style={{
                  height: hours.length * HOUR_PX,
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--border) ${HOUR_PX - 1}px, var(--border) ${HOUR_PX}px)`
                }}
              >
                {placed
                  .filter((act) => act.stageId === stage.id)
                  .map((act) => (
                    <button
                      key={act.eventId}
                      type="button"
                      onClick={() => setEditing(act)}
                      className={cn(
                        'absolute inset-x-1 overflow-hidden rounded-md border bg-primary/10 px-2 py-1 text-left text-xs shadow-sm transition-colors hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-ring',
                        act.status === 'cancelled' && 'line-through opacity-50',
                        clashes.has(act.eventId) && 'border-destructive bg-destructive/10'
                      )}
                      style={{
                        top: ((act.start - from * 60) / 60) * HOUR_PX,
                        height: Math.max(((act.end - act.start) / 60) * HOUR_PX, 22)
                      }}
                    >
                      <span className="block truncate font-medium">{act.bandName}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {act.setStart}–{act.setEnd}
                      </span>
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {adding && <ActDialog production={production} open onOpenChange={setAdding} />}
      {editing && (
        <ActDialog
          key={editing.eventId}
          production={production}
          act={editing}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </div>
  )
}
