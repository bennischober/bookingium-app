import { useEffect, useMemo, useState } from 'react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { LoadingRow } from '@/components/load-states'
import { pdfThumbnails } from '@/lib/pdfThumbnails'
import type { DocumentDto, EventDocumentDto } from '../../../../main/api/schemas/document.schema'
import { shownName } from './documentSort'
import { PdfPageGrid } from './PdfPageGrid'
import { pageEdits, startPages, type EditorPage } from './pdfTools'
import { t } from '../../../../main/i18n/translate'

/** Small pictures of every page, as data URLs */
function useThumbnails(data: Uint8Array | undefined): { images: string[]; error: string | null } {
  const [images, setImages] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!data) return
    let cancelled = false
    void (async () => {
      try {
        const next = await pdfThumbnails(data, () => cancelled)
        if (!cancelled) setImages(next)
      } catch (renderError) {
        if (!cancelled)
          setError(renderError instanceof Error ? renderError.message : String(renderError))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data])
  return { images, error }
}

/** "Seiten bearbeiten": turn pages of a PDF document or take them out */
export function PdfPagesDialog({
  document,
  onClose,
  onSaved
}: {
  document: DocumentDto | EventDocumentDto
  onClose: () => void
  onSaved: () => void
}) {
  const bytes = trpcReact.document.pdfBytes.useQuery(document.id, { cacheTime: 0 })
  const data = useMemo(
    () => (bytes.data ? Uint8Array.from(atob(bytes.data), (c) => c.charCodeAt(0)) : undefined),
    [bytes.data]
  )
  const { images, error } = useThumbnails(data)
  // null until the first change: every page as it is
  const [changed, setPages] = useState<EditorPage[] | null>(null)
  const pages = changed ?? startPages(images.length)

  const save = trpcReact.document.editPdfPages.useMutation({
    onSuccess: () => {
      toast.success(t('Seiten gespeichert. Die alte Datei liegt im Papierkorb.'))
      onSaved()
      onClose()
    },
    onError: (saveError) =>
      toast.error(t('Die Seiten konnten nicht gespeichert werden'), {
        description: saveError.message
      })
  })

  const edits = pageEdits(pages)
  const failed = bytes.error?.message ?? error

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col">
        <DialogHeader>
          <DialogTitle>
            {t('Seiten von „{{name}}“ bearbeiten', { name: shownName(document) })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'Seiten drehen oder herausnehmen. Beim Speichern kommt die alte Datei in den Papierkorb.'
            )}
          </DialogDescription>
        </DialogHeader>

        {failed ? (
          <p className="text-sm text-destructive">{failed}</p>
        ) : pages.length === 0 ? (
          <LoadingRow>{t('Seiten werden geladen…')}</LoadingRow>
        ) : (
          <PdfPageGrid
            images={images}
            pages={pages}
            onChange={setPages}
            className="min-h-0 overflow-y-auto p-1"
          />
        )}

        <DialogFooter>
          {pages.length > 0 && pages.every((page) => page.removed) && (
            <p className="mr-auto self-center text-sm text-destructive">
              {t('Mindestens eine Seite muss bleiben.')}
            </p>
          )}
          <Button variant="outline" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button
            disabled={!edits || edits.length === 0 || save.isPending}
            onClick={() => edits && save.mutate({ id: document.id, pages: edits })}
          >
            {save.isPending ? t('Wird gespeichert…') : t('Speichern')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
