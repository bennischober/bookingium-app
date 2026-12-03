import { useState } from 'react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { ActDto, ProductionDto } from '../../../../main/api/schemas/production.schema'
import { daysOf } from './timetable'
import { dayName } from './productionFormat'
import { t } from '../../../../main/i18n/translate'

const NO_STAGE = 'none'

/**
 * Books an act for the own event (band, day, stage, set times, fee) or, given `act`, moves it
 * in the timetable. Contract, hotel and documents of the act live on its event page.
 */
export function ActDialog({
  production,
  act,
  open,
  onOpenChange
}: {
  production: ProductionDto
  /** The act to place; undefined books a new one */
  act?: ActDto
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const days = daysOf(production.startDate, production.endDate)
  const bands = trpcReact.band.getListItems.useQuery(undefined, { enabled: open && !act })
  const [bandId, setBandId] = useState<number | null>(null)
  const [date, setDate] = useState(act?.date ?? days[0])
  const [stage, setStage] = useState(
    act?.stageId != null
      ? String(act.stageId)
      : production.stages[0]
        ? String(production.stages[0].id)
        : NO_STAGE
  )
  const [setStart, setSetStart] = useState(act?.setStart ?? '')
  const [setEnd, setSetEnd] = useState(act?.setEnd ?? '')
  const [fee, setFee] = useState('')

  const utils = trpcReact.useUtils()
  const done = () => {
    void utils.production.invalidate()
    onOpenChange(false)
  }
  const onError = (error: { message: string }) =>
    toast.error(t('Act konnte nicht gespeichert werden'), { description: error.message })
  const add = trpcReact.production.addAct.useMutation({ onSuccess: done, onError })
  const place = trpcReact.production.placeAct.useMutation({ onSuccess: done, onError })

  const stageId = stage === NO_STAGE ? null : Number(stage)
  const times = { setStart: setStart || null, setEnd: setEnd || null }
  const save = () => {
    if (act) {
      place.mutate({ eventId: act.eventId, date, stageId, ...times })
      return
    }
    if (bandId === null) {
      toast.error(t('Bitte eine Band auswählen'))
      return
    }
    const feeValue = fee.trim() === '' ? null : Number(fee.replace(',', '.'))
    add.mutate({
      productionId: production.id,
      bandId,
      date,
      stageId,
      ...times,
      fee: feeValue !== null && Number.isFinite(feeValue) ? feeValue : null
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{act ? act.bandName : t('Act hinzufügen')}</DialogTitle>
          <DialogDescription>
            {act
              ? t('Tag, Bühne und Spielzeit im Timetable.')
              : t('Vertrag, Hotel und Dokumente pflegst du danach auf der Seite des Acts.')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {!act && (
            <div className="space-y-2">
              <Label htmlFor="act-band">{t('Band')}</Label>
              <SearchableSelect
                id="act-band"
                value={bandId}
                onChange={setBandId}
                options={(bands.data ?? []).map((band) => ({ value: band.id, label: band.name }))}
                noneLabel={t('Band wählen')}
                searchPlaceholder={t('Band suchen…')}
                emptyText={t('Keine Band gefunden.')}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t('Tag')}</Label>
              <Select value={date} onValueChange={setDate}>
                <SelectTrigger aria-label={t('Tag')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {days.map((day) => (
                    <SelectItem key={day} value={day}>
                      {dayName(day)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t('Bühne')}</Label>
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger aria-label={t('Bühne')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_STAGE}>{t('Noch offen')}</SelectItem>
                  {production.stages.map((entry) => (
                    <SelectItem key={entry.id} value={String(entry.id)}>
                      {entry.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="act-start">{t('Beginn')}</Label>
              <Input
                id="act-start"
                type="time"
                value={setStart}
                onChange={(event) => setSetStart(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="act-end">{t('Ende')}</Label>
              <Input
                id="act-end"
                type="time"
                value={setEnd}
                onChange={(event) => setSetEnd(event.target.value)}
              />
            </div>
          </div>

          {!act && (
            <div className="space-y-2">
              <Label htmlFor="act-fee">{t('Gage netto (optional)')}</Label>
              <Input
                id="act-fee"
                inputMode="decimal"
                placeholder="0,00"
                value={fee}
                onChange={(event) => setFee(event.target.value)}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Abbrechen')}
          </Button>
          <Button onClick={save} disabled={add.isPending || place.isPending}>
            {t('Speichern')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
