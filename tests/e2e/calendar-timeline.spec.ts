// E2E: the month grid with calendar weeks, and the timeline of a show and a release
import { test, expect } from '@playwright/test'
import Database from 'better-sqlite3'
import { addDays, format, getISOWeek } from 'date-fns'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchApp, type AppHandle } from './helpers/launch'

let h: AppHandle
let dir: string
let showId: number
let releaseId: number
const day = (offset: number) => format(addDays(new Date(), offset), 'yyyy-MM-dd')

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bookingum-timeline-'))
  // The first start makes the database with its demo data, the second shows what is put in
  h = await launchApp({ userData: dir })
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
  await h.close()
  const db = new Database(join(dir, 'data', 'bookingum.db'))
  const bandId = (db.prepare('SELECT id FROM band ORDER BY id').get() as { id: number }).id
  const insert = (sql: string, ...values: unknown[]) =>
    Number(db.prepare(sql).run(...values).lastInsertRowid)
  showId = insert(
    `INSERT INTO deal_memo (name, band_id, date, status, contract_sent_at) VALUES ('Probeshow', ?, ?, 'confirmed', ?)`,
    bandId,
    day(24),
    day(-6)
  )
  insert(
    `INSERT INTO deal_memo_deposit (deal_memo_id, position, amount_cents, due_date) VALUES (?, 1, 50000, ?)`,
    showId,
    day(-2)
  )
  releaseId = insert(
    `INSERT INTO release (title, band_id, release_date, preorder_digital_date) VALUES ('Probealbum', ?, ?, ?)`,
    bandId,
    day(80),
    day(30)
  )
  const measure = (title: string, status: string, start: number, end: number) =>
    insert(
      `INSERT INTO marketing_action (band_id, release_id, kind, title, status, start_date, end_date) VALUES (?, ?, 'other', ?, ?, ?, ?)`,
      bandId,
      releaseId,
      title,
      status,
      day(start),
      day(end)
    )
  measure('Plakate drucken', 'done', -10, -4)
  measure('Radio-Kampagne', 'booked', 50, 85)
  db.close()
  h = await launchApp({ userData: dir })
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

test('the calendar shows weeks, entries and deadlines, and opens a week', async () => {
  const { page } = h
  await page.evaluate((d) => (window.location.hash = `#/calendar?day=${d}`), day(3))
  const week = page.getByRole('button', { name: `KW ${getISOWeek(addDays(new Date(), 3))}` })
  await expect(week).toBeVisible()
  // The advancing of the show in 24 days is due that day, in the grid and in the day's panel
  await expect(page.getByRole('button', { name: 'Probeshow · Advancing fertig' })).toBeVisible()
  await expect(page.getByTestId('selected-day')).toContainText('Advancing fertig · Probeshow')
  await page.screenshot({ path: 'tests/e2e/__screenshots__/calendar-month.png' })

  // The arrow keys go from day to day
  await page.locator(`[data-day="${day(3)}"]`).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(`[data-day="${day(4)}"]`)).toBeFocused()
  await page.keyboard.press('ArrowLeft')

  await week.click()
  await expect(page.getByRole('tab', { name: 'Woche' })).toHaveAttribute('data-state', 'active')
  await expect(page.locator('[data-day]')).toHaveCount(7)
  await page.screenshot({ path: 'tests/e2e/__screenshots__/calendar-week.png' })
  await page.getByRole('tab', { name: 'Liste' }).click()
  await expect(page.locator('[data-day]')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Monat' }).click()

  // A double click on a day creates an event there
  await page.locator(`[data-day="${day(3)}"]`).dblclick()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
})

test('a show has its schedule, which folds and takes own items', async () => {
  const { page } = h
  await page.evaluate((id) => (window.location.hash = `#/events/${id}`), showId)
  const plan = page.getByRole('region', { name: 'Zeitplan' })
  await expect(plan).toContainText('2 überfällig')
  await expect(plan.getByRole('listitem').filter({ hasText: 'Vorkasse' })).toContainText(
    '(überfällig)'
  )

  await plan.getByRole('button', { name: 'Punkt' }).click()
  const dialog = page.getByRole('dialog', { name: 'Neue Wiedervorlage' })
  await dialog.getByLabel('Notiz').fill('Gästeliste schicken')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(plan.getByRole('listitem').filter({ hasText: 'Gästeliste' })).toBeVisible()
  await page.screenshot({ path: 'tests/e2e/__screenshots__/timeline-event.png' })

  // A row opens where it is changed
  await plan.getByRole('button', { name: /^Advancing fertig/ }).click()
  await expect(page).toHaveURL(/tab=(advancing|itinerary)/)

  // Folded stays folded, on other pages too
  await page.getByRole('tab', { name: 'Übersicht' }).click()
  await plan.getByRole('button', { name: /^Zeitplan/ }).click()
  await expect(plan.getByRole('listitem')).toHaveCount(0)
  await page.evaluate((id) => (window.location.hash = `#/releases/${id}`), releaseId)
  await expect(page.getByRole('heading', { name: 'Probealbum' })).toBeVisible()
  await expect(plan.getByRole('listitem')).toHaveCount(0)
  await plan.getByRole('button', { name: /^Zeitplan/ }).click()
  await expect(plan.getByRole('listitem')).toHaveCount(4)
  await page.screenshot({ path: 'tests/e2e/__screenshots__/timeline-release.png' })
})
