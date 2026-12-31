import { useState } from 'react'
import { FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PdfToolsDialog } from '@/components/documents/PdfToolsDialog'
import { t } from '../../../../main/i18n/translate'

/** Top bar "PDF": the PDF tools from anywhere, for files that are not filed at a record */
export function PdfToolsButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={t('PDF bearbeiten')}
        title={t('PDF bearbeiten: Seiten drehen, herausnehmen, zusammenfügen')}
        onClick={() => setOpen(true)}
      >
        <FileText className="h-4 w-4" />
        <span className="hidden md:inline">PDF</span>
      </Button>
      {open && <PdfToolsDialog onClose={() => setOpen(false)} />}
    </>
  )
}
