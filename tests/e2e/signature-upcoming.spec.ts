// E2E: the event list shows upcoming events only when asked to, and a person keeps
// the image of a signature. Fictitious data only.
import { test, expect } from '@playwright/test'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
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
  const edit = () => page.getByRole('button', { name: 'Bearbeiten' }).first().click()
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
