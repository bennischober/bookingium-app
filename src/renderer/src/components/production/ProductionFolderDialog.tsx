import { useState } from 'react'
import { FileText, FolderOpen, Plus, Upload } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { DropOverlay } from '@/components/ui/drop-overlay'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useFileDrop } from '@/hooks/useFileDrop'
import { ShowFolderDialog } from '@/components/show-folder/ShowFolderDialog'
import type { ProductionFolderDto } from '../../../../main/api/schemas/production.schema'
import { t } from '../../../../main/i18n/translate'

const files = (count: number) =>
  count === 1 ? t('1 Datei') : t('{{count}} Dateien', { count: count })

/**
 * "Ordner einlesen" of an own event: its folder (contracts, invoices, daysheets of all acts) is
 * sorted by act; each act's files then go through the show folder import of the act's page
 * (deal, settlement, hotel, contacts, documents). A stored band named in the folder that is no
 * act yet can be added first.
 */
export function ProductionFolderDialog({
  productionId,
  startDate,
  open,
  onOpenChange
}: {
  productionId: number
  /** New acts start on the event's first day */
  startDate: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const utils = trpcReact.useUtils()
  const [paths, setPaths] = useState<string[]>([])
  const [sorted, setSorted] = useState<ProductionFolderDto | null>(null)
  const [reading, setReading] = useState<{ eventId: number; paths: string[] } | null>(null)

  const sort = trpcReact.production.sortFolder.useMutation({
    onSuccess: setSorted,
    onError: (error) => toast.error(t('Ordner nicht gelesen'), { description: error.message })
  })
  const addAct = trpcReact.production.addAct.useMutation({
    onSuccess: () => {
      void utils.production.invalidate()
      // sorted again: the band's files now belong to its act
      sort.mutate({ productionId, paths })
    },
    onError: (error) => toast.error(t('Act nicht angelegt'), { description: error.message })
  })

  const read = (next: string[]) => {
    if (next.length === 0) return
    setPaths(next)
    sort.mutate({ productionId, paths: next })
  }
  const { dragging, dropProps } = useFileDrop({ disabled: sort.isPending, onFiles: read })

  const close = () => {
    setSorted(null)
    setPaths([])
    onOpenChange(false)
  }

  return (
    <>
      <Dialog open={open && reading === null} onOpenChange={(next) => !next && close()}>
        <DialogContent className="flex max-h-[calc(100vh-4rem)] w-[calc(100vw-2rem)] max-w-3xl flex-col">
          <DialogHeader>
            <DialogTitle>{t('Ordner einlesen')}</DialogTitle>
            <DialogDescription>
              {sorted
                ? t(
                    'Die Dateien sind den Acts zugeordnet. „Einlesen“ zeigt je Act, was aus Vertrag, Rechnung, Daysheet und Abrechnung übernommen wird.'
                  )
                : t(
                    'Den Ordner des Events hierher ziehen: Verträge, Rechnungen, Day-/Infosheets und Abrechnungen aller Acts. Zugeordnet wird nach dem Bandnamen im Ordner, im Dateinamen oder im Text.'
                  )}
            </DialogDescription>
          </DialogHeader>

          {!sorted && (
            <div
              className="relative flex min-h-56 flex-1 flex-col items-center justify-center gap-4 rounded-lg border-2 border-dashed p-6 text-center"
              {...dropProps}
            >
              <DropOverlay
                show={dragging}
                title={t('Hier ablegen')}
                hint={t('Ordner oder Dateien')}
              />
              {sort.isPending ? (
                <>
                  <Spinner className="size-8" />
                  <p className="text-sm text-muted-foreground">{t('Dateien werden gelesen…')}</p>
                </>
              ) : (
                <>
                  <Upload className="h-10 w-10 text-muted-foreground" />
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      variant="outline"
                      onClick={async () => read(await window.api.pickShowFolder('folder'))}
                    >
                      <FolderOpen className="h-4 w-4" />
                      {t('Ordner wählen…')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => read(await window.api.pickShowFolder('files'))}
                    >
                      <FileText className="h-4 w-4" />
                      {t('Dateien wählen…')}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}

          {sorted && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t('Acts')}</h3>
                {sorted.acts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('Keine Datei nennt einen Act dieses Events.')}
                  </p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {sorted.acts.map((act) => (
                      <li
                        key={act.bandId}
                        className="flex items-center justify-between gap-3 px-3 py-2"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{act.bandName}</span>
                          <span className="text-sm text-muted-foreground">
                            {files(act.paths.length)}
                          </span>
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setReading({ eventId: act.eventId!, paths: act.paths })}
                        >
                          {t('Einlesen')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {sorted.newBands.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">{t('Bands, die noch kein Act sind')}</h3>
                  <ul className="divide-y rounded-lg border">
                    {sorted.newBands.map((band) => (
                      <li
                        key={band.bandId}
                        className="flex items-center justify-between gap-3 px-3 py-2"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{band.bandName}</span>
                          <span className="text-sm text-muted-foreground">
                            {files(band.paths.length)}
                          </span>
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={addAct.isPending || sort.isPending}
                          onClick={() =>
                            addAct.mutate({ productionId, bandId: band.bandId, date: startDate })
                          }
                        >
                          <Plus className="h-4 w-4" />
                          {t('Als Act anlegen')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {sorted.unmatched.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">{t('Keinem Act zugeordnet')}</h3>
                  <ul className="space-y-0.5 text-sm text-muted-foreground">
                    {sorted.unmatched.map((file) => (
                      <li key={file.path} className="truncate">
                        {file.name}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {reading && (
        <ShowFolderDialog
          eventId={reading.eventId}
          initialPaths={reading.paths}
          open
          onOpenChange={(next) => !next && setReading(null)}
        />
      )}
    </>
  )
}
