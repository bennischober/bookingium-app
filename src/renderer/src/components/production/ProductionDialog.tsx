import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { confirmDelete } from '@/lib/confirm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
import {
  RIGHTS_SOCIETY_LABELS,
  RightsSociety,
  type ProductionDto
} from '../../../../main/api/schemas/production.schema'
import { t } from '../../../../main/i18n/translate'

/**
 * Creates an own event, or edits one: name, days, site, promoting company, capacity and - when
 * editing - the collecting society and notes. A new event takes its duties and society from the
 * promoter's country; editing never rewrites the duties.
 */
export function ProductionDialog({
  production,
  open,
  onOpenChange
}: {
  /** The event to edit; undefined creates one */
  production?: ProductionDto
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const utils = trpcReact.useUtils()
  const venues = trpcReact.venue.getListItems.useQuery(undefined, { enabled: open })
  const companies = trpcReact.company.getListItems.useQuery(undefined, { enabled: open })
  const [name, setName] = useState(production?.name ?? '')
  const [startDate, setStartDate] = useState(production?.startDate ?? '')
  const [endDate, setEndDate] = useState(production?.endDate ?? '')
  const [venueId, setVenueId] = useState<number | null>(production?.venueId ?? null)
  const [organizerCompanyId, setOrganizer] = useState<number | null>(
    production?.organizerCompanyId ?? null
  )
  const [capacity, setCapacity] = useState(production?.capacity?.toString() ?? '')
  const [rightsSociety, setRightsSociety] = useState<RightsSociety>(
    production?.rightsSociety ?? 'gema'
  )
  const [notes, setNotes] = useState(production?.notes ?? '')

  const onError = (error: { message: string }) =>
    toast.error(t('Event konnte nicht gespeichert werden'), { description: error.message })
  const create = trpcReact.production.create.useMutation({
    onSuccess: (id) => {
      onOpenChange(false)
      void utils.production.invalidate()
      void navigate({ to: '/productions/$productionId', params: { productionId: String(id) } })
    },
    onError
  })
  const update = trpcReact.production.update.useMutation({
    onSuccess: () => {
      onOpenChange(false)
      void utils.production.invalidate()
    },
    onError
  })
  const remove = trpcReact.production.delete.useMutation({
    onSuccess: () => {
      onOpenChange(false)
      void utils.production.invalidate()
      void navigate({ to: '/productions' })
    },
    onError: (error) =>
      toast.error(t('Event konnte nicht gelöscht werden'), { description: error.message })
  })

  const end = endDate || startDate
  const capacityValue = capacity.trim() === '' ? null : Number(capacity)
  const capacityValid =
    capacityValue === null || (Number.isInteger(capacityValue) && capacityValue > 0)
  const valid = name.trim() !== '' && startDate !== '' && end >= startDate && capacityValid

  const save = () => {
    if (!valid) return
    const fields = {
      name,
      startDate,
      endDate: end,
      venueId,
      organizerCompanyId,
      capacity: capacityValue
    }
    if (production) update.mutate({ id: production.id, ...fields, rightsSociety, notes })
    else create.mutate(fields)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{production ? t('Event bearbeiten') : t('Neues Event')}</DialogTitle>
          <DialogDescription>
            {production
              ? t('Die Pflichtenliste bleibt, wie sie ist – neue Pflichten trägst du dort ein.')
              : t(
                  'Pflichten und Verwertungsgesellschaft (GEMA, AKM, SUISA) richten sich nach dem Land der Veranstalter-Firma.'
                )}
          </DialogDescription>
        </DialogHeader>
        <form
          id="production-form"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="production-name">{t('Name')}</Label>
            <Input
              id="production-name"
              autoFocus
              placeholder={t('z. B. Summer Sound 2027')}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="production-start">{t('Erster Tag')}</Label>
              <Input
                id="production-start"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="production-end">{t('Letzter Tag')}</Label>
              <Input
                id="production-end"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="production-venue">{t('Ort (optional)')}</Label>
            <SearchableSelect
              id="production-venue"
              value={venueId}
              onChange={setVenueId}
              options={(venues.data ?? []).map((venue) => ({ value: venue.id, label: venue.name }))}
              noneLabel={t('Noch offen')}
              searchPlaceholder={t('Ort suchen…')}
              emptyText={t('Kein Ort gefunden.')}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="production-organizer">{t('Veranstalter')}</Label>
              <SearchableSelect
                id="production-organizer"
                value={organizerCompanyId}
                onChange={setOrganizer}
                options={(companies.data ?? []).map((company) => ({
                  value: company.id,
                  label: company.name
                }))}
                noneLabel={t('Standardfirma')}
                searchPlaceholder={t('Firma suchen…')}
                emptyText={t('Keine Firma gefunden.')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="production-capacity">{t('Kapazität (optional)')}</Label>
              <Input
                id="production-capacity"
                inputMode="numeric"
                placeholder={t('Besucher')}
                aria-invalid={!capacityValid}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
            </div>
          </div>
          {production && (
            <>
              <div className="space-y-2">
                <Label>{t('Musikrechte über')}</Label>
                <Select
                  value={rightsSociety}
                  onValueChange={(value) => setRightsSociety(value as RightsSociety)}
                >
                  <SelectTrigger aria-label={t('Musikrechte über')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RightsSociety.options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {RIGHTS_SOCIETY_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="production-notes">{t('Notizen')}</Label>
                <Textarea
                  id="production-notes"
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </>
          )}
        </form>
        <DialogFooter className="sm:justify-between">
          {production ? (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={remove.isPending}
              onClick={async () => {
                if (await confirmDelete(production.name)) remove.mutate({ id: production.id })
              }}
            >
              {t('Löschen')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t('Abbrechen')}
            </Button>
            <Button
              type="submit"
              form="production-form"
              disabled={!valid || create.isPending || update.isPending}
            >
              {production ? t('Speichern') : t('Anlegen')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
