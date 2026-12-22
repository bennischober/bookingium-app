// E2E (#246): a new invoice that DATEV wrote already is issued with DATEV's number. The number
// is checked in the form, which the service tests in datev.test.ts never go through.
import { test, expect, type Locator } from '@playwright/test'
import { launchApp, type AppHandle } from './helpers/launch'
import { dismissToasts } from './helpers/toasts'

const REFUSAL = 'Bitte die Rechnungsnummer aus DATEV eintragen (nur Ziffern).'

let h: AppHandle

test.beforeAll(async () => {
  h = await launchApp()
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
})

/** A new invoice, to be issued at once and marked as written in DATEV */
async function openForm(): Promise<Locator> {
  const { page } = h
  await page.getByRole('link', { name: 'Rechnungen' }).first().click()
  await page.getByRole('button', { name: '+ Neue Rechnung' }).click()
  const form = page.getByRole('dialog', { name: 'Neue Rechnung anlegen' })
  await form.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'Gestellt' }).click()
  await form.getByRole('checkbox', { name: /Rechnung schon in DATEV erstellt/ }).check()
  return form
}

async function submitWith(form: Locator, number: string): Promise<void> {
  await form.getByRole('tab', { name: '1. Grunddaten' }).click()
  await form.getByLabel('Rechnungsnummer aus DATEV').fill(number)
  await form.getByRole('tab', { name: '3. Abschließen' }).click()
  await form.getByRole('button', { name: 'Rechnung stellen' }).click()
}

/** The invoices as the app stores them, asked over its own tRPC */
const storedInvoices = () =>
  h.page.evaluate(
    () =>
      new Promise<Array<{ invoiceNumber: number | null; id: number }>>((resolve, reject) => {
        const { electronTRPC } = window as unknown as {
          electronTRPC: {
            sendMessage: (message: unknown) => void
            onMessage: (
              listener: (message: {
                id: number
                result?: { data: { items: Array<{ invoiceNumber: number | null; id: number }> } }
                error?: { message: string }
              }) => void
            ) => void
          }
        }
        const id = Math.floor(Math.random() * 1e9)
        electronTRPC.onMessage((message) => {
          if (message.id !== id) return
          if (message.result) resolve(message.result.data.items)
          else reject(new Error(message.error?.message))
        })
        electronTRPC.sendMessage({
          method: 'request',
          operation: {
            id,
            type: 'query',
            path: 'invoice.getAllPaginated',
            input: { page: 1, pageSize: 50 },
            context: {}
          }
        })
      })
  )

test('issues a new invoice with the number DATEV gave it', async () => {
  const { page } = h
  const form = await openForm()
  // The demo data's default company used 1041 already, the other one did not
  await form.getByRole('combobox', { name: 'Rechnungssteller' }).click()
  await page.getByRole('option', { name: 'Soundwave Records' }).click()
  // An invoice over 0 is never issued, so it needs a line; its fields have no linked labels
  await form.getByRole('tab', { name: '2. Positionen' }).click()
  await form.getByRole('textbox').first().fill('Testposition')
  await form.getByRole('spinbutton').nth(1).fill('100')
  await form.getByRole('button', { name: 'Position hinzufügen' }).last().click()
  await expect(form.getByText('Testposition')).toBeVisible()
  await submitWith(form, '1041')

  const confirm = page.getByRole('dialog', { name: 'Rechnung jetzt stellen?' })
  await expect(confirm).toContainText('Sie erhält die Nummer 1041 aus DATEV')
  await confirm.getByRole('button', { name: 'Rechnung stellen' }).click()
  await expect(form).toBeHidden()

  await expect(page.getByText('Rechnung #1041 gestellt')).toBeVisible()
  const newest = (await storedInvoices()).sort((a, b) => b.id - a.id)[0]
  expect(newest.invoiceNumber).toBe(1041)
})

for (const number of ['', 'abc', 'd']) {
  test(`refuses "${number}" as DATEV's number`, async () => {
    const { page } = h
    const before = (await storedInvoices()).length
    const form = await openForm()
    await submitWith(form, number)
    await expect(page.getByText(REFUSAL)).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Rechnung jetzt stellen?' })).toHaveCount(0)
    expect(await storedInvoices()).toHaveLength(before)

    await dismissToasts(page)
    await page.reload()
    await page.waitForSelector('text=Dashboard', { timeout: 15_000 })
  })
}
