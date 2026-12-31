// E2E: income and expenses in the Auswertung - filters, "Wofür", budgets and the CSV export.
import { test, expect } from '@playwright/test'
import Database from 'better-sqlite3'
import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchApp, type AppHandle } from './helpers/launch'

let h: AppHandle
let dir: string
const year = new Date().getFullYear()

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bookingum-finance-'))
  // The first start makes the database, the receipts are put in, the second start shows them
  h = await launchApp({ userData: dir })
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
  await h.close()
  const db = new Database(join(dir, 'data', 'bookingum.db'))
  const add = db.prepare(
    `INSERT INTO receipt (file_name, file_path, file_size, receipt_date, amount_cents, supplier_name, expense_kind)
     VALUES ('beleg.pdf', 'receipts/beleg.pdf', 1, ?, ?, ?, ?)`
  )
  add.run(`${year}-01-10`, 2000, 'Abo Beispiel', 'software')
  add.run(`${year}-01-12`, 45000, 'Technik Beispiel', 'equipment')
  add.run(`${year}-01-14`, 12000, 'Hotel Beispiel', '')
  add.run(`${year - 1}-01-14`, 1000, 'Abo Beispiel', 'software')
  db.close()
  h = await launchApp({ userData: dir })
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

test('shows, filters, budgets and exports the expenses', async () => {
  const { page } = h
  await page.getByRole('link', { name: 'Auswertung' }).first().click()
  await expect(page.getByRole('heading', { name: 'Wofür gebe ich Geld aus?' })).toBeVisible()
  await expect(page.getByText('Ausgaben ohne „Wofür“: 1.')).toBeVisible()

  // Naming what a receipt was for, straight from the list of items
  await page.getByRole('button', { name: 'Hotel Beispiel' }).last().click()
  const receipt = page.getByRole('dialog', { name: 'Beleg bearbeiten' })
  await receipt.getByRole('combobox', { name: 'Wofür' }).click()
  await page.getByRole('option', { name: 'Reise & Hotel' }).click()
  await receipt.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Ausgaben ohne „Wofür“: 1.')).toHaveCount(0)

  await page.getByRole('button', { name: 'Budgets' }).click()
  const budgets = page.getByRole('dialog', { name: 'Budgets' })
  await budgets.getByLabel('Technik & Equipment').fill('10')
  await budgets.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText(/^Technik & Equipment: 450,00\s€ ausgegeben, Budget/)).toBeVisible()
  // The bars once had no height
  const bar = page
    .getByRole('listitem', { name: /^Januar: / })
    .locator('div')
    .last()
  expect((await bar.boundingBox())!.height).toBeGreaterThan(10)
  await page.screenshot({ path: 'tests/e2e/__screenshots__/finance-report.png' })
  await page.getByRole('combobox', { name: 'Zeitraum' }).click()
  await page.getByRole('option', { name: 'Januar' }).click()
  await page.getByRole('button', { name: /^Technik & Equipment/ }).click()
  await expect(page.getByRole('button', { name: 'Filter zurücksetzen' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Abo Beispiel/ })).toHaveCount(0)

  const out = join(dir, 'Export.csv')
  await h.app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: path })) as never
  }, out)
  await page.getByRole('button', { name: 'Als CSV speichern' }).click()
  await expect
    .poll(() => {
      try {
        return readFileSync(out, 'utf-8')
      } catch {
        return ''
      }
    })
    .toContain('Technik Beispiel')
  expect(readFileSync(out, 'utf-8')).not.toContain('Abo Beispiel')
})
