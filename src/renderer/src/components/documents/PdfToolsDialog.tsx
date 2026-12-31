import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, FilePlus2, X } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { pdfThumbnails } from '@/lib/pdfThumbnails'
import { useFileDrop } from '@/hooks/useFileDrop'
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
import { PdfPageGrid } from './PdfPageGrid'
import { mergedPages, moved, startPages, type EditorPage } from './pdfTools'
import { t } from '../../../../main/i18n/translate'

type OpenPdf = { key: number; name: string; path: string; images: string[]; pages: EditorPage[] }

/**
 * Top bar "PDF": turn or take out pages of any PDF on this computer, or put several into one.
 * The result is a new file; the originals stay. Documents of a record have the same tools in
 * their list (PdfPagesDialog, MergePdfsDialog).
 */
export function PdfToolsDialog({ onClose }: { onClose: () => void }) {
  const [files, setFiles] = useState<OpenPdf[]>([])
  const [loading, setLoading] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const nextKey = useRef(0)

  const add = async (picked: File[]) => {
    setLoading(true)
    for (const file of picked) {
      try {
        const images = await pdfThumbnails(new Uint8Array(await file.arrayBuffer()))
        const opened: OpenPdf = {
          key: nextKey.current++,
          name: file.name,
          path: window.api.getPathForFile(file),
          images,
          pages: startPages(images.length)
        }
        setFiles((current) => [...current, opened])
      } catch (error) {
        toast.error(t('„{{name}}“ konnte nicht gelesen werden', { name: file.name }), {
          description: error instanceof Error ? error.message : undefined
        })
      }
    }
    setLoading(false)
  }
  const { dragging, dropProps } = useFileDrop({
    extensions: ['pdf'],
    disabled: loading,
    onFiles: (_paths, dropped) => add(dropped)
  })

  const openExport = trpcReact.dataExport.openExport.useMutation({
    onError: (error) =>
      toast.error(t('Datei konnte nicht geöffnet werden'), { description: error.message })
  })
  const save = trpcReact.dataExport.savePdf.useMutation({
    onSuccess: (filePath) => {
      if (!filePath) return
      toast.success(t('PDF gespeichert'), {
        description: filePath,
        action: { label: t('Öffnen'), onClick: () => openExport.mutate(filePath) }
      })
      onClose()
    },
    onError: (error) =>
      toast.error(t('Das PDF konnte nicht gespeichert werden'), { description: error.message })
  })

  const pages = mergedPages(files.map((file) => file.pages))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col" {...dropProps}>
        <DialogHeader>
          <DialogTitle>{t('PDF bearbeiten')}</DialogTitle>
          <DialogDescription>
            {t(
              'Seiten drehen oder herausnehmen und mehrere PDFs zu einem zusammenfügen. Gespeichert wird eine neue Datei.'
            )}
          </DialogDescription>
        </DialogHeader>

        <input
          ref={picker}
          type="file"
          accept=".pdf"
          multiple
          className="hidden"
          aria-label={t('PDFs auswählen')}
          onChange={(event) => {
            const picked = Array.from(event.target.files ?? [])
            // the same file can be picked again
            event.target.value = ''
            void add(picked)
          }}
        />

        <div
          className={cn(
            'flex min-h-0 flex-col gap-4 overflow-y-auto rounded border p-3',
            dragging && 'border-primary bg-primary/5'
          )}
        >
          {files.map((file, i) => (
            <section key={file.key} aria-label={file.name} className="flex flex-col gap-2">
              <div className="flex items-center gap-1">
                <h3 className="min-w-0 flex-1 truncate text-sm font-medium" title={file.path}>
                  {file.name}
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('{{name}} nach oben', { name: file.name })}
                  disabled={i === 0}
                  onClick={() => setFiles((current) => moved(current, i, -1))}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('{{name}} nach unten', { name: file.name })}
                  disabled={i === files.length - 1}
                  onClick={() => setFiles((current) => moved(current, i, 1))}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('{{name}} entfernen', { name: file.name })}
                  onClick={() =>
                    setFiles((current) => current.filter((other) => other.key !== file.key))
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <PdfPageGrid
                images={file.images}
                pages={file.pages}
                onChange={(next) =>
                  setFiles((current) =>
                    current.map((other) =>
                      other.key === file.key ? { ...other, pages: next } : other
                    )
                  )
                }
              />
            </section>
          ))}
          {loading ? (
            <LoadingRow>{t('Seiten werden geladen…')}</LoadingRow>
          ) : (
            <Button
              variant="outline"
              className="self-center"
              onClick={() => picker.current?.click()}
            >
              <FilePlus2 className="h-4 w-4" />
              {files.length === 0 ? t('PDFs auswählen oder hierher ziehen') : t('Weiteres PDF')}
            </Button>
          )}
        </div>

        <DialogFooter>
          {files.length > 0 && pages.length === 0 && (
            <p className="mr-auto self-center text-sm text-destructive">
              {t('Mindestens eine Seite muss bleiben.')}
            </p>
          )}
          <Button variant="outline" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button
            disabled={pages.length === 0 || loading || save.isPending}
            onClick={() => save.mutate({ paths: files.map((file) => file.path), pages })}
          >
            {save.isPending ? t('Wird gespeichert…') : t('Speichern unter…')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
