import { useState } from 'react'
import { Trash2, X } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/load-states'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { ProductionDto, ShiftDto } from '../../../../main/api/schemas/production.schema'
import { daysOf } from './timetable'
import { dayName } from './productionFormat'
import { t } from '../../../../main/i18n/translate'

/** Areas offered while typing; any other may be typed */
const AREAS = ['Einlass', 'Kasse', 'Bar', 'Backstage', 'Auf-/Abbau', 'Parkplatz', 'Awareness']

/** One shift: its helpers as chips, a field to add one, filled against needed */
function ShiftRow({ shift, productionId }: { shift: ShiftDto; productionId: number }) {
  const utils = trpcReact.useUtils()
  const [helper, setHelper] = useState('')
  const onError = (error: { message: string }) =>
    toast.error(t('Schicht nicht gespeichert'), { description: error.message })
  const save = trpcReact.production.saveShift.useMutation({
    onSuccess: () => {
      setHelper('')
      void utils.production.invalidate()
    },
    onError
  })
  const remove = trpcReact.production.deleteShift.useMutation({
    onSettled: () => void utils.production.invalidate(),
    onError
  })
  const withHelpers = (helpers: string[]) => save.mutate({ ...shift, productionId, helpers })
  const missing = shift.needed - shift.helpers.length

  return (
    <tr className="group border-t align-top">
      <td className="whitespace-nowrap px-3 py-2 tabular-nums">
        {shift.start}–{shift.end}
      </td>
      <td className="px-3 py-2 font-medium">{shift.area}</td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {shift.helpers.map((name, index) => (
            <span
              key={`${name}-${index}`}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"
            >
              {name}
              <button
                type="button"
                className="rounded-full hover:text-destructive"
                aria-label={t('{{name}} aus der Schicht nehmen', { name })}
                onClick={() => withHelpers(shift.helpers.filter((_, i) => i !== index))}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {missing > 0 && (
            <Input
              className="h-7 w-36 text-xs"
              placeholder={t('Name + Enter')}
              aria-label={t('Helfer für {{area}} eintragen', { area: shift.area })}
              value={helper}
              onChange={(event) => setHelper(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && helper.trim()) {
                  event.preventDefault()
                  withHelpers([...shift.helpers, helper.trim()])
                }
              }}
            />
          )}
        </div>
      </td>
      <td
        className={cn(
          'whitespace-nowrap px-3 py-2 text-right tabular-nums',
          missing > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-green-700 dark:text-green-400'
        )}
      >
        {shift.helpers.length}/{shift.needed}
      </td>
      <td className="pr-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={t('Schicht löschen')}
          onClick={() => remove.mutate({ id: shift.id })}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </td>
    </tr>
  )
}

/** Helper shifts per day: area, time, how many are needed and who works them */
export function ShiftsTab({ production }: { production: ProductionDto }) {
  const utils = trpcReact.useUtils()
  const days = daysOf(production.startDate, production.endDate)
  const [date, setDate] = useState(days[0])
  const [area, setArea] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [needed, setNeeded] = useState('2')
  const save = trpcReact.production.saveShift.useMutation({
    onSuccess: () => {
      setArea('')
      void utils.production.invalidate()
    },
    onError: (error) => toast.error(t('Schicht nicht gespeichert'), { description: error.message })
  })
  const neededValue = Number(needed)
  const valid = area.trim() !== '' && start !== '' && end !== '' && neededValue >= 1
  const open = production.shifts.reduce(
    (sum, shift) => sum + Math.max(0, shift.needed - shift.helpers.length),
    0
  )

  return (
    <div className="space-y-6">
      {production.shifts.length > 0 && (
        <p className="text-sm">
          {open === 0 ? (
            <span className="text-green-700 dark:text-green-400">
              {t('Alle Schichten sind besetzt.')}
            </span>
          ) : (
            <span className="text-amber-700 dark:text-amber-400">
              {t('Noch {{count}} Helfer gesucht.', { count: open })}
            </span>
          )}
        </p>
      )}

      <form
        className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid)
            save.mutate({
              productionId: production.id,
              date,
              start,
              end,
              area,
              needed: neededValue,
              helpers: []
            })
        }}
      >
        {days.length > 1 && (
          <Select value={date} onValueChange={setDate}>
            <SelectTrigger className="w-36" aria-label={t('Tag')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {days.map((entry) => (
                <SelectItem key={entry} value={entry}>
                  {dayName(entry)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Input
          className="w-52"
          list="production-shift-areas"
          placeholder={t('Bereich, z. B. Einlass')}
          aria-label={t('Bereich')}
          value={area}
          onChange={(event) => setArea(event.target.value)}
        />
        <datalist id="production-shift-areas">
          {AREAS.map((entry) => (
            <option key={entry} value={entry} />
          ))}
        </datalist>
        <Input
          type="time"
          className="w-28"
          aria-label={t('Beginn')}
          value={start}
          onChange={(event) => setStart(event.target.value)}
        />
        <Input
          type="time"
          className="w-28"
          aria-label={t('Ende')}
          value={end}
          onChange={(event) => setEnd(event.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Input
            type="number"
            min={1}
            className="w-20"
            aria-label={t('Helfer benötigt')}
            value={needed}
            onChange={(event) => setNeeded(event.target.value)}
          />
          {t('Helfer')}
        </label>
        <Button type="submit" disabled={!valid || save.isPending}>
          {t('Schicht anlegen')}
        </Button>
      </form>

      {production.shifts.length === 0 ? (
        <EmptyState className="rounded-lg border px-4 py-8 text-center">
          {t('Noch keine Schichten. Lege Bereiche wie Einlass, Bar oder Auf-/Abbau an.')}
        </EmptyState>
      ) : (
        days
          .filter((entry) => production.shifts.some((shift) => shift.date === entry))
          .map((entry) => (
            <section key={entry}>
              <h3 className="mb-2 text-sm font-semibold">{dayName(entry)}</h3>
              <table className="w-full rounded-md border text-sm">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="w-28 px-3 py-2 font-medium">{t('Zeit')}</th>
                    <th className="w-40 px-3 py-2 font-medium">{t('Bereich')}</th>
                    <th className="px-3 py-2 font-medium">{t('Helfer')}</th>
                    <th className="w-20 px-3 py-2 text-right font-medium">{t('Besetzt')}</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {production.shifts
                    .filter((shift) => shift.date === entry)
                    .map((shift) => (
                      <ShiftRow key={shift.id} shift={shift} productionId={production.id} />
                    ))}
                </tbody>
              </table>
            </section>
          ))
      )}
    </div>
  )
}
