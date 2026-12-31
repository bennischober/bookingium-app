import { RotateCw, Trash2, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { turned, type EditorPage } from './pdfTools'
import { t } from '../../../../main/i18n/translate'

/** The pages of one PDF as small pictures, each with "Drehen" and "Herausnehmen" */
export function PdfPageGrid({
  images,
  pages,
  onChange,
  className
}: {
  images: string[]
  pages: EditorPage[]
  onChange: (pages: EditorPage[]) => void
  className?: string
}) {
  const change = (at: number, next: EditorPage) =>
    onChange(pages.map((page, i) => (i === at ? next : page)))
  return (
    <ul className={cn('grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4', className)}>
      {pages.map((page, i) => (
        <li key={page.index} className="flex flex-col items-center gap-2">
          <div
            className={cn(
              'flex h-[200px] w-[170px] items-center justify-center rounded border bg-muted/40',
              page.removed && 'opacity-30'
            )}
          >
            <img
              src={images[page.index]}
              alt={t('Seite {{n}}', { n: page.index + 1 })}
              className="max-h-[180px] max-w-[150px] bg-white shadow transition-transform"
              style={{ transform: `rotate(${page.rotate}deg)` }}
            />
          </div>
          <div className="flex items-center gap-1">
            <span className="mr-1 text-xs text-muted-foreground">
              {t('Seite {{n}}', { n: page.index + 1 })}
            </span>
            <Button
              variant="ghost"
              size="sm"
              title={t('Drehen')}
              aria-label={t('Seite {{n}} drehen', { n: page.index + 1 })}
              disabled={page.removed}
              onClick={() => change(i, turned(page))}
            >
              <RotateCw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title={page.removed ? t('Behalten') : t('Herausnehmen')}
              aria-label={
                page.removed
                  ? t('Seite {{n}} behalten', { n: page.index + 1 })
                  : t('Seite {{n}} herausnehmen', { n: page.index + 1 })
              }
              className={page.removed ? undefined : 'hover:text-destructive'}
              onClick={() => change(i, { ...page, removed: !page.removed })}
            >
              {page.removed ? <Undo2 className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}
