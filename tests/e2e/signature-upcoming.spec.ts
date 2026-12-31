// E2E: the event list shows upcoming events only when asked to, and a person keeps
// the image of a signature. Fictitious data only.
import { test, expect } from '@playwright/test'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { openContract } from './helpers/contract'
import { launchApp, type AppHandle } from './helpers/launch'

let h: AppHandle
let fixtureDir: string
const shots = resolve(process.cwd(), 'tests/e2e/__screenshots__')

test.beforeAll(async () => {
  fixtureDir = mkdtempSync(join(tmpdir(), 'bookingum-signature-'))
  mkdirSync(shots, { recursive: true })
  h = await launchApp()
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
  rmSync(fixtureDir, { recursive: true, force: true })
})

test('filters the event list to upcoming events', async () => {
  const { page } = h
  await page.getByRole('link', { name: 'Events' }).first().click()
  const rows = page.locator('tbody tr')
  await expect(rows.first()).toBeVisible()
  const all = await rows.count()
  expect(all).toBeGreaterThanOrEqual(2)

  // The list is sorted by date and the seed's events are all ahead: the second one's day is "today"
  const shown = /(\d{2})\.(\d{2})\.(\d{4})/.exec((await rows.nth(1).textContent()) ?? '')!
  await page.clock.setFixedTime(new Date(`${shown[3]}-${shown[2]}-${shown[1]}T12:00:00`))

  await page.getByRole('combobox', { name: 'Zeitraum' }).click()
  await page.getByRole('option', { name: 'Nur zukünftige' }).click()
  await expect(rows).toHaveCount(all - 1)
  await expect(rows.first()).toContainText(shown[0])
  await page.screenshot({ path: join(shots, 'events-upcoming.png') })
  await page.clock.setFixedTime(new Date())
})

test('keeps the signature of a person', async () => {
  const { page } = h
  const file = join(fixtureDir, 'signature.png')
  // drawn by the page itself: no image of a real signature in the repository
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 300
    canvas.height = 90
    const pen = canvas.getContext('2d')!
    pen.lineWidth = 4
    pen.moveTo(10, 70)
    pen.bezierCurveTo(80, -40, 120, 160, 180, 40)
    pen.bezierCurveTo(200, 0, 240, 90, 290, 30)
    pen.stroke()
    return canvas.toDataURL('image/png').split(',')[1]
  })
  writeFileSync(file, Buffer.from(png, 'base64'))

  await page.getByRole('link', { name: 'Personen' }).first().click()
  await page.locator('tbody tr').first().click()
  const edit = () => page.getByRole('button', { name: 'Bearbeiten', exact: true }).first().click()
  await edit()
  const sheet = page.getByRole('dialog', { name: 'Person bearbeiten' })
  await sheet.locator('input[type="file"]').setInputFiles(file)
  await expect(sheet.getByAltText('Unterschrift')).toBeVisible()
  await sheet.getByAltText('Unterschrift').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(shots, 'person-signature.png') })
  await sheet.getByRole('button', { name: 'Speichern' }).click()
  await expect(sheet).toBeHidden()

  await edit()
  await expect(sheet.getByAltText('Unterschrift')).toBeVisible()

  // Removing it deletes the file, but only with the save
  const logos = join(await h.app.evaluate(({ app }) => app.getPath('userData')), 'storage', 'logos')
  const files = () =>
    readdirSync(logos, { recursive: true }).filter((name) => String(name).includes('person_'))
  await sheet.getByRole('button', { name: 'Entfernen' }).click()
  expect(files()).toHaveLength(1)
  await sheet.getByRole('button', { name: 'Speichern' }).click()
  await expect(sheet).toBeHidden()
  expect(files()).toHaveLength(0)
})

test('lets a person of the company sign its contracts', async () => {
  const { page } = h
  const file = join(fixtureDir, 'signature.png')
  const sheet = page.getByRole('dialog', { name: 'Firma bearbeiten' })
  const openCompany = async () => {
    await page.getByRole('link', { name: 'Firmen' }).first().click()
    const row = page.locator('tr', { hasText: 'Live Music Berlin GmbH' }).first()
    await row.getByRole('button', { name: 'Bearbeiten' }).click()
  }
  const save = async () => {
    await sheet.getByRole('button', { name: 'Speichern' }).click()
    await expect(sheet).toBeHidden()
  }

  // As before: an image of the company alone
  await openCompany()
  await sheet.locator('input[type="file"]').nth(1).setInputFiles(file)
  await expect(sheet.getByAltText('Unterschrift')).toBeVisible()
  await save()

  // Someone is chosen: the image is not theirs until it is taken over
  await openCompany()
  await expect(sheet.getByAltText('Unterschrift')).toBeVisible()
  await sheet.getByLabel('Unterschrift für Verträge (optional)').click()
  await page.getByRole('option', { name: /Tom Manager/ }).click()
  await expect(sheet.getByAltText('Unterschrift')).toBeHidden()
  await sheet.getByRole('button', { name: 'Bisheriges Firmenbild übernehmen' }).click()
  await expect(sheet.getByAltText('Unterschrift')).toBeVisible()
  await sheet.getByAltText('Unterschrift').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(shots, 'company-signatory.png') })
  await save()

  await openCompany()
  await expect(sheet.getByLabel('Unterschrift für Verträge (optional)')).toContainText(
    'Tom Manager'
  )
  await expect(sheet.getByAltText('Unterschrift')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()

  // The same image is now the person's
  await page.getByRole('link', { name: 'Personen' }).first().click()
  await page.locator('tbody tr', { hasText: 'Manager' }).first().click()
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).first().click()
  const person = page.getByRole('dialog', { name: 'Person bearbeiten' })
  await expect(person.getByAltText('Unterschrift')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(person).toBeHidden()

  // and stands on the contract
  await page.getByRole('link', { name: 'Events' }).first().click()
  await page.locator('tbody tr').first().click()
  await openContract(page)
  await page.waitForURL(/contract\/print/)
  await page.waitForSelector('canvas[data-page="1"]', { timeout: 30_000 })
  await expect(page.locator('.paged-source img[src^="data:image/png"]')).toHaveCount(1)
  writeFileSync(join(shots, 'contract-signatory.pdf'), await h.printPageToPdf())
})

test('keeps the management’s signature from staff access until it is allowed', async () => {
  const { page } = h
  const toContract = async () => {
    await page.getByRole('link', { name: 'Events' }).first().click()
    await page.locator('tbody tr').first().click()
    await openContract(page)
    await page.waitForURL(/contract\/print/)
    await page.waitForSelector('canvas[data-page="1"]', { timeout: 30_000 })
  }
  const toSettings = async () => {
    await page.getByRole('button', { name: 'Zurück' }).first().click()
    await page.getByRole('link', { name: 'Einstellungen' }).first().click()
  }
  const signature = page.locator('.paged-source img[src^="data:image/png"]')

  await toSettings()
  await page.getByRole('button', { name: 'Mitarbeiterzugang einschalten…' }).click()
  await page.getByRole('button', { name: 'Einschalten', exact: true }).click()
  const own = page.getByLabel('Verträge unterschreiben als')
  await expect(own).toContainText('Niemand, von Hand')
  await own.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(shots, 'staff-signature.png') })
  await toContract()
  await expect(signature).toHaveCount(0)

  await toSettings()
  await page.getByRole('button', { name: 'Entsperren' }).click()
  await page.getByLabel('Darf mit der Unterschrift der Geschäftsführung unterschreiben').click()
  await page.getByRole('button', { name: 'Wieder sperren' }).click()
  await expect(own).toContainText('Geschäftsführung')
  await toContract()
  await expect(signature).toHaveCount(1)
})
