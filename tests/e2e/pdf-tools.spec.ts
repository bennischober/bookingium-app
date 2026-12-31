// E2E: the top bar's "PDF" button turns, drops and merges pages of files on the computer.
import { test, expect } from '@playwright/test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PDFDocument } from 'pdf-lib'
import { launchApp, type AppHandle } from './helpers/launch'

let h: AppHandle
let dir: string

/** A PDF whose pages have widths `firstWidth`, +100, … so each page can be told apart */
async function writePdf(name: string, pages: number, firstWidth: number): Promise<string> {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++)
    doc.addPage([firstWidth + i * 100, 500]).drawText(`${name} ${i + 1}`)
  const file = join(dir, name)
  writeFileSync(file, await doc.save())
  return file
}

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bookingum-pdf-tools-'))
  h = await launchApp()
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
  rmSync(dir, { recursive: true, force: true })
})

test('edits and merges PDFs from the top bar', async () => {
  const { page } = h
  const files = [await writePdf('Vertrag.pdf', 2, 200), await writePdf('Rider.pdf', 1, 600)]
  const originals = files.map((file) => readFileSync(file))
  const out = join(dir, 'Zusammen.pdf')
  await h.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: path })) as never
  }, out)

  await page.getByRole('button', { name: 'PDF bearbeiten' }).click()
  const dialog = page.getByRole('dialog', { name: 'PDF bearbeiten' })
  await expect(dialog.getByRole('button', { name: 'Speichern unter…' })).toBeDisabled()
  await dialog.locator('input[type="file"]').setInputFiles(files)

  const contract = dialog.getByRole('region', { name: 'Vertrag.pdf' })
  await expect(contract.getByRole('img')).toHaveCount(2)
  await expect(dialog.getByRole('region', { name: 'Rider.pdf' }).getByRole('img')).toHaveCount(1)
  await contract.getByRole('button', { name: 'Seite 1 herausnehmen' }).click()
  await contract.getByRole('button', { name: 'Seite 2 drehen' }).click()
  await dialog.getByRole('button', { name: 'Rider.pdf nach oben' }).click()
  await page.screenshot({ path: 'tests/e2e/__screenshots__/pdf-tools.png' })
  await dialog.getByRole('button', { name: 'Speichern unter…' }).click()
  await expect(page.getByText('PDF gespeichert')).toBeVisible()
  await expect(dialog).toHaveCount(0)

  const result = (await PDFDocument.load(readFileSync(out))).getPages()
  expect(result.map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([
    [600, 0],
    [300, 90]
  ])
  // the originals stay as they were
  files.forEach((file, i) => expect(readFileSync(file).equals(originals[i])).toBe(true))
})
