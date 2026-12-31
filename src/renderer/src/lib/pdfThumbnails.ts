import { loadPdfjs } from './pdfjs'

const THUMB_WIDTH = 150

/** Small pictures of every page, as data URLs; stops early once `cancelled` says so */
export async function pdfThumbnails(
  data: Uint8Array,
  cancelled: () => boolean = () => false
): Promise<string[]> {
  const pdfjs = await loadPdfjs()
  const doc = await pdfjs.getDocument({ data: data.slice(), isEvalSupported: false }).promise
  try {
    const images: string[] = []
    for (let i = 1; i <= doc.numPages && !cancelled(); i++) {
      const page = await doc.getPage(i)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: (THUMB_WIDTH * 2) / base.width })
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas nicht verfügbar')
      await page.render({ canvasContext: ctx, viewport }).promise
      images.push(canvas.toDataURL('image/png'))
    }
    return images
  } finally {
    void doc.destroy()
  }
}
