// E2E: an own event (Eigenveranstaltung) created in the UI, acts placed in the timetable, a
// promoter check ticked, a duty and a budget line added. Fictitious data only.
import { test, expect } from '@playwright/test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { launchApp, type AppHandle } from './helpers/launch'

let h: AppHandle
const shots = resolve(process.cwd(), 'tests/e2e/__screenshots__')

/** A tRPC call the way the renderer's ipcLink makes it */
function trpc<T>(type: 'query' | 'mutation', path: string, input?: unknown): Promise<T> {
  return h.page.evaluate(
    ({ type, path, input }) =>
      new Promise((resolve, reject) => {
        const w = window as unknown as {
          electronTRPC: {
            sendMessage: (m: unknown) => void
            onMessage: (
              cb: (m: {
                id: number
                result?: { data: unknown }
                error?: { message: string }
              }) => void
            ) => void
          }
        }
        const id = Math.floor(Math.random() * 1e9)
        w.electronTRPC.onMessage((m) => {
          if (m.id !== id) return
          if (m.error) reject(new Error(m.error.message))
          else resolve(m.result?.data)
        })
        w.electronTRPC.sendMessage({
          method: 'request',
          operation: { id, type, path, input, context: {} }
        })
      }),
    { type, path, input }
  ) as Promise<T>
}

const shot = async (name: string): Promise<void> => {
  await h.page.screenshot({ path: resolve(shots, `production-${name}.png`) }).catch(() => {})
}

test.beforeAll(async () => {
  mkdirSync(shots, { recursive: true })
  h = await launchApp()
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
})

test('own event: create, timetable, acts, passes, shifts, tickets, duties, budget', async () => {
  const page = h.page
  const company = await trpc<{ id: number }>('mutation', 'company.create', {
    name: 'Beispiel Band GbR'
  })
  const bandA = await trpc<{ id: number }>('mutation', 'band.create', {
    name: 'Die Beispiele',
    companyId: company.id
  })
  const bandB = await trpc<{ id: number }>('mutation', 'band.create', {
    name: 'Muster Orchester',
    companyId: company.id
  })

  // Not in the menu before the first own event: "+ Neu" starts it
  await expect(
    page.getByLabel('Hauptnavigation').getByRole('link', { name: 'Eigene Events' })
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Neu anlegen' }).click()
  await page.getByRole('menuitem', { name: 'Eigenes Event' }).click()
  await page.getByLabel('Name').fill('Summer Sound 2027')
  await page.getByLabel('Erster Tag').fill('2027-07-16')
  await page.getByLabel('Letzter Tag').fill('2027-07-17')
  await shot('create')
  await page.getByRole('button', { name: 'Anlegen' }).click()

  await expect(page.getByRole('heading', { name: 'Summer Sound 2027' })).toBeVisible()
  await expect(
    page.getByLabel('Hauptnavigation').getByRole('link', { name: 'Eigene Events' })
  ).toBeVisible()
  const id = Number(page.url().match(/productions\/(\d+)/)?.[1])
  const stages = (await trpc<{ stages: Array<{ id: number }> }>('query', 'production.get', { id }))
    .stages
  for (const [bandId, setStart, setEnd] of [
    [bandA.id, '20:00', '21:15'],
    [bandB.id, '21:45', '23:30']
  ] as const) {
    await trpc('mutation', 'production.addAct', {
      productionId: id,
      bandId,
      date: '2027-07-16',
      stageId: stages[0].id,
      setStart,
      setEnd,
      fee: 1500
    })
  }
  await page.reload()
  await expect(page.getByText('Nächste Fristen')).toBeVisible()
  await shot('overview')

  await page.getByRole('tab', { name: 'Timetable' }).click()
  await expect(page.getByRole('button', { name: /Die Beispiele/ })).toBeVisible()
  await shot('timetable')

  await page.getByRole('tab', { name: /Acts & Advancing/ }).click()
  // Checked once the save comes back, so click and wait instead of check()
  await page.getByRole('checkbox', { name: 'Die Beispiele: Rider' }).click()
  await expect(page.getByRole('checkbox', { name: 'Die Beispiele: Rider' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Die Beispiele: Rider' })).toBeChecked()
  await shot('acts')

  await page.getByRole('tab', { name: 'Pflichten' }).click()
  await expect(page.getByText('GEMA: Event anmelden').first()).toBeVisible()
  await page.getByLabel('Neue Aufgabe').fill('Bauzaun bestellen')
  await page.getByRole('button', { name: 'Hinzufügen' }).click()
  await expect(page.getByText('Bauzaun bestellen')).toBeVisible()
  await shot('tasks')

  await page.getByRole('tab', { name: 'Pässe & Gäste' }).click()
  await page.getByLabel('Name für den Pass').fill('Erika Beispiel')
  await page.getByRole('button', { name: 'Hinzufügen' }).click()
  await page.getByRole('checkbox', { name: 'Erika Beispiel: ausgegeben' }).click()
  await expect(page.getByRole('checkbox', { name: 'Erika Beispiel: ausgegeben' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Erika Beispiel: ausgegeben' })).toBeChecked()
  await shot('passes')

  await page.getByRole('tab', { name: 'Helfer' }).click()
  await page.getByLabel('Bereich', { exact: true }).fill('Einlass')
  await page.getByLabel('Beginn').fill('18:00')
  await page.getByLabel('Ende').fill('23:00')
  await page.getByRole('button', { name: 'Schicht anlegen' }).click()
  await page.getByLabel('Helfer für Einlass eintragen').fill('Anna Muster')
  await page.getByLabel('Helfer für Einlass eintragen').press('Enter')
  await expect(page.getByText('Anna Muster')).toBeVisible()
  await expect(page.getByText('Noch 1 Helfer gesucht.')).toBeVisible()
  await shot('shifts')

  await page.getByRole('tab', { name: 'Tickets' }).click()
  await page.getByLabel('Tickets verkauft').fill('640')
  await page.getByLabel('Umsatz brutto').fill('19200')
  await page.getByRole('button', { name: 'Meldung speichern' }).click()
  await expect(page.getByRole('cell', { name: '640' })).toBeVisible()
  await shot('tickets')

  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click()
  await page.getByLabel('Kapazität (optional)').fill('1200')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('/ 1.200')).toBeVisible()

  await page.getByRole('tab', { name: 'Budget' }).click()
  await page.getByLabel('Ticketumsatz geplant').fill('25000')
  await page.getByLabel('Ticketumsatz geplant').press('Enter')
  await page.getByLabel('Neuer Posten').first().fill('Sponsoring')
  await page.getByLabel('Plan', { exact: true }).first().fill('5000')
  await page.getByRole('button', { name: 'Hinzufügen' }).first().click()
  await expect(page.getByRole('cell', { name: 'Sponsoring', exact: true })).toBeVisible()
  // 25.000 tickets + 5.000 sponsoring - 3.000 fees
  await expect(page.getByText('27.000,00 €')).toBeVisible()
  await shot('budget')

  // The act's own page says it belongs to the event and leads back
  const acts = (await trpc<{ acts: Array<{ eventId: number }> }>('query', 'production.get', { id }))
    .acts
  await page.evaluate((eventId) => (location.hash = `#/events/${eventId}`), acts[0].eventId)
  await expect(page.getByText(/Act eures eigenen Events/)).toBeVisible()
  // Agency work is gone for an act we promote: no offer; the settlement is ours with the act
  await expect(page.getByRole('button', { name: 'Angebot' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Vertrag', exact: true })).toBeVisible()
  await shot('act-hub')
  await page.getByRole('tab', { name: 'Geld' }).click()
  await expect(page.getByText('Gage & Tickets')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Abrechnung mit dem Act' })).toBeVisible()
  await page.getByRole('link', { name: 'Zu Summer Sound 2027' }).click()
  await expect(page.getByRole('heading', { name: 'Summer Sound 2027' })).toBeVisible()

  // The event's folder: files sorted by act, each act read through its show folder import
  const folder = mkdtempSync(join(tmpdir(), 'summer-sound-'))
  try {
    mkdirSync(join(folder, 'Die Beispiele'))
    writeFileSync(
      join(folder, 'Die Beispiele', 'Daysheet.txt'),
      ['Daysheet', 'Get in: 14:00', 'Soundcheck: 16:00', 'Hotel: kein Hotel'].join('\n')
    )
    writeFileSync(join(folder, 'Genehmigung.txt'), 'Ordnungsamt')
    await h.app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as never
    }, folder)
    await page.getByRole('button', { name: 'Ordner einlesen' }).click()
    await page.getByRole('button', { name: 'Ordner wählen…' }).click()
    const sorted = page.getByRole('dialog')
    await expect(sorted.getByText('Die Beispiele')).toBeVisible()
    await expect(sorted.getByText('Genehmigung.txt')).toBeVisible()
    await shot('folder')
    await sorted.getByRole('button', { name: 'Einlesen' }).click()
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'Show-Ordner einlesen' })
    ).toBeVisible()
    await expect(page.getByRole('dialog').getByText('Daysheet.txt').first()).toBeVisible()
    // "Hotel: kein Hotel" is no hotel to create
    await expect(page.getByRole('dialog').getByText('Hotel anlegen und zuordnen')).toHaveCount(0)
    await shot('folder-act')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
