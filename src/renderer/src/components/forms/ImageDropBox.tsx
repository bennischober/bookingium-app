import { useEffect, useState } from 'react'
import { useFileDrop } from '@/hooks/useFileDrop'
import { t } from '../../../../main/i18n/translate'

// Resolves a stored relative logo/signature path to a displayable URL
function LogoPreview({ path, alt }: { path: string; alt: string }) {
  const [src, setSrc] = useState<string>('')

  useEffect(() => {
    let revoked = false
    if (!path) return

    void window.api.getLogoPath(path).then((result) => {
      if (result.success && result.dataUrl && !revoked) {
        setSrc(result.dataUrl)
      }
    })

    return () => {
      revoked = true
    }
  }, [path])

  if (!src) return null

  return (
    <img src={src} alt={alt} className="h-16 max-w-32 object-contain rounded border bg-white" />
  )
}

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'svg'] as const
/** What a PDF can embed (the travel expense report) */
export const PDF_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg'] as const

/** The logo or signature preview; an image dropped onto it replaces it */
export function ImageDropBox({
  path,
  empty,
  alt = t('Firmenlogo'),
  extensions = IMAGE_EXTENSIONS,
  onFile
}: {
  path: string
  empty: string
  alt?: string
  extensions?: readonly string[]
  onFile: (sourcePath: string) => void
}) {
  const { dragging, dropProps } = useFileDrop({
    extensions,
    single: true,
    onFiles: ([file]) => onFile(file)
  })
  return (
    <div
      className={`rounded ${dragging ? 'ring-2 ring-primary ring-offset-2' : ''}`}
      title={t('Bild hierher ziehen')}
      {...dropProps}
    >
      {path ? (
        <LogoPreview path={path} alt={alt} />
      ) : (
        <div className="flex h-16 w-32 items-center justify-center rounded border border-dashed px-1 text-center text-xs text-muted-foreground">
          {dragging ? t('Hier ablegen') : t('{{empty}} · Bild hierher ziehen', { empty })}
        </div>
      )}
    </div>
  )
}
