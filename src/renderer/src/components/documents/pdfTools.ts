// The rules behind "Seiten bearbeiten" and "PDFs zusammenfügen", apart from the dialogs.

/** A page in the editor: its place in the file, the quarter turns added, and whether it goes */
export type EditorPage = { index: number; rotate: 0 | 90 | 180 | 270; removed: boolean }

export const isPdfName = (fileName: string): boolean => /\.pdf$/i.test(fileName)

export const startPages = (count: number): EditorPage[] =>
  Array.from({ length: count }, (_, index) => ({ index, rotate: 0, removed: false }))

/** A quarter turn clockwise */
export const turned = (page: EditorPage): EditorPage => ({
  ...page,
  rotate: ((page.rotate + 90) % 360) as EditorPage['rotate']
})

/** What is sent: the pages that stay, with their turns; null when nothing changed */
export function pageEdits(
  pages: EditorPage[]
): { index: number; rotate: EditorPage['rotate'] }[] | null {
  const kept = pages.filter((page) => !page.removed)
  const changed = kept.length !== pages.length || kept.some((page) => page.rotate !== 0)
  return changed ? kept.map(({ index, rotate }) => ({ index, rotate })) : null
}

/** The pages of several files put one after the other, as places in the merged PDF */
export function mergedPages(
  files: EditorPage[][]
): { index: number; rotate: EditorPage['rotate'] }[] {
  let before = 0
  return files.flatMap((pages) => {
    const offset = before
    before += pages.length
    return pages
      .filter((page) => !page.removed)
      .map(({ index, rotate }) => ({ index: offset + index, rotate }))
  })
}

/** The list with the entry at `from` moved one place up (-1) or down (+1) */
export function moved<T>(list: T[], from: number, by: -1 | 1): T[] {
  const to = from + by
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}
