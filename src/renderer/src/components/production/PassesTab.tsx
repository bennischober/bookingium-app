import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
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
import {
  PASS_KIND_LABELS,
  PassKind,
  type PassDto,
  type ProductionDto
} from '../../../../main/api/schemas/production.schema'
import { daysOf } from './timetable'
import { dayName } from './productionFormat'
import { t } from '../../../../main/i18n/translate'

const OWN = 'own'
const ALL_DAYS = 'all'

/**
 * Passes and guest list: per act its crew and guests, and the event's own (press, staff). Ticked
 * when the pass is handed out at the gate, so the box office sees who is still to come.
 */
export function PassesTab({ production }: { production: ProductionDto }) {
  const utils = trpcReact.useUtils()
  const refresh = () => void utils.production.invalidate()
  const onError = (error: { message: string }) =>
    toast.error(t('Pass nicht gespeichert'), { description: error.message })
  const setIssued = trpcReact.production.setPassIssued.useMutation({
    onMutate: ({ id, issued }) =>
      utils.production.get.setData({ id: production.id }, (current) =>
        current
          ? {
              ...current,
              passes: current.passes.map((pass) => (pass.id === id ? { ...pass, issued } : pass))
            }
          : current
      ),
    onSettled: refresh,
    onError
  })
  const remove = trpcReact.production.deletePass.useMutation({ onSettled: refresh, onError })
  const days = daysOf(production.startDate, production.endDate)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<PassKind>('guest')
  const [owner, setOwner] = useState(OWN)
  const [day, setDay] = useState(ALL_DAYS)
  const save = trpcReact.production.savePass.useMutation({
    onSuccess: () => {
      setName('')
      refresh()
    },
    onError
  })

  const groups: Array<{ key: string; title: string; passes: PassDto[] }> = [
    {
      key: OWN,
      title: t('Eigene (Presse, Personal, Gäste)'),
      passes: production.passes.filter((pass) => pass.eventId === null)
    },
    ...production.acts.map((act) => ({
      key: String(act.eventId),
      title: act.bandName,
      passes: production.passes.filter((pass) => pass.eventId === act.eventId)
    }))
  ].filter((group) => group.passes.length > 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" aria-label={t('Pässe nach Art')}>
        {PassKind.options.map((option) => {
          const ofKind = production.passes.filter((pass) => pass.kind === option)
          if (ofKind.length === 0) return null
          return (
            <Badge key={option} variant="outline" className="px-3 py-1 text-sm font-normal">
              {PASS_KIND_LABELS[option]}{' '}
              <span className="ml-1 font-semibold tabular-nums">
                {ofKind.filter((pass) => pass.issued).length}/{ofKind.length}
              </span>
            </Badge>
          )
        })}
      </div>

      <form
        className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim())
            save.mutate({
              productionId: production.id,
              eventId: owner === OWN ? null : Number(owner),
              name,
              kind,
              date: day === ALL_DAYS ? null : day
            })
        }}
      >
        <Input
          className="min-w-56 flex-1"
          placeholder={t('Name, z. B. Erika Beispiel')}
          aria-label={t('Name für den Pass')}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Select value={kind} onValueChange={(value) => setKind(value as PassKind)}>
          <SelectTrigger className="w-32" aria-label={t('Art des Passes')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PassKind.options.map((option) => (
              <SelectItem key={option} value={option}>
                {PASS_KIND_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={owner} onValueChange={setOwner}>
          <SelectTrigger className="w-48" aria-label={t('Gehört zu')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OWN}>{t('Eigene')}</SelectItem>
            {production.acts.map((act) => (
              <SelectItem key={act.eventId} value={String(act.eventId)}>
                {act.bandName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {days.length > 1 && (
          <Select value={day} onValueChange={setDay}>
            <SelectTrigger className="w-36" aria-label={t('Gültig')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_DAYS}>{t('Alle Tage')}</SelectItem>
              {days.map((entry) => (
                <SelectItem key={entry} value={entry}>
                  {dayName(entry)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button type="submit" disabled={!name.trim() || save.isPending}>
          {t('Hinzufügen')}
        </Button>
      </form>

      {groups.length === 0 ? (
        <EmptyState className="rounded-lg border px-4 py-8 text-center">
          {t('Noch keine Pässe. Trage die Crew der Acts aus der Crewliste und die Gästeliste ein.')}
        </EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {groups.map((group) => (
            <section key={group.key}>
              <h3 className="mb-2 text-sm font-semibold">
                {group.title}{' '}
                <span className="font-normal text-muted-foreground">({group.passes.length})</span>
              </h3>
              <ul className="divide-y rounded-md border text-sm">
                {group.passes.map((pass) => (
                  <li key={pass.id} className="group flex items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={pass.issued}
                      aria-label={t('{{name}}: ausgegeben', { name: pass.name })}
                      onChange={(event) =>
                        setIssued.mutate({ id: pass.id, issued: event.target.checked })
                      }
                    />
                    <span className={cn('flex-1', pass.issued && 'text-muted-foreground')}>
                      {pass.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {PASS_KIND_LABELS[pass.kind]}
                      {pass.date && ` · ${dayName(pass.date)}`}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label={t('Pass löschen')}
                      onClick={() => remove.mutate({ id: pass.id })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
