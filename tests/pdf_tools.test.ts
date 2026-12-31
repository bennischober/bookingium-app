import { describe, expect, it } from 'vitest'
import {
  isPdfName,
  mergedPages,
  moved,
  pageEdits,
  startPages,
  turned
} from '../src/renderer/src/components/documents/pdfTools'

describe('pdf tool rules', () => {
  it('sends nothing until a page is turned or removed', () => {
    const pages = startPages(3)
    expect(pageEdits(pages)).toBeNull()
    expect(pageEdits([turned(pages[0]), { ...pages[1], removed: true }, pages[2]])).toEqual([
      { index: 0, rotate: 90 },
      { index: 2, rotate: 0 }
    ])
  })

  it('turns round in quarter steps', () => {
    let page = startPages(1)[0]
    for (let i = 0; i < 4; i++) page = turned(page)
    expect(page.rotate).toBe(0)
  })

  it('moves entries one place and stops at the ends', () => {
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
  })

  it('counts the pages of several files through, removed ones included', () => {
    const [a, b] = [startPages(2), startPages(2)]
    expect(
      mergedPages([
        [a[0], { ...a[1], removed: true }],
        [turned(b[0]), b[1]]
      ])
    ).toEqual([
      { index: 0, rotate: 0 },
      { index: 2, rotate: 90 },
      { index: 3, rotate: 0 }
    ])
  })

  it('knows PDFs by name', () => {
    expect(isPdfName('Vertrag.PDF')).toBe(true)
    expect(isPdfName('rider.docx')).toBe(false)
  })
})
