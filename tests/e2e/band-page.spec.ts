// E2E: the band page (tabs, members, events, contracts, invoices) and documents for
// bands and events in readable folders (storage/documents/<type>/<id>-<name>/).
import { test, expect } from '@playwright/test'
import { existsSync, mkdtempSync, rmSync, writeFileSync, readdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { launchApp, type AppHandle } from './helpers/launch'

let h: AppHandle
let fixtureDir: string

const BAND = 'The Electric Waves'
const EVENT = 'The Electric Waves - Berlin Tour'

/** Next "Dateien auswählen" returns this file */
async function pickFile(name: string): Promise<string> {
  const file = join(fixtureDir, name)
  writeFileSync(file, `${name} content`)
  await h.app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as never
  }, file)
  return file
}

test.beforeAll(async () => {
  fixtureDir = mkdtempSync(join(tmpdir(), 'bookingum-docs-'))
  h = await launchApp()
  await h.page.waitForSelector('text=Dashboard', { timeout: 15_000 })
})

test.afterAll(async () => {
  await h.close()
  rmSync(fixtureDir, { recursive: true, force: true })
})

test('band page shows members, events, contracts, invoices and documents', async () => {
  const { page } = h
  await page.getByRole('link', { name: 'Bands' }).first().click()
  await page.locator('tr', { hasText: BAND }).first().click()

  await expect(page.getByRole('heading', { name: BAND })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'breadcrumb' })).toContainText(BAND)
  await expect(page.getByRole('link', { name: 'Soundwave Records' })).toBeVisible()

  // Members are part of the overview
  await expect(page.getByRole('button', { name: 'Person hinzufügen' })).toBeVisible()
  await expect(page.getByText('John Rockstar')).toBeVisible()

  await page.getByRole('tab', { name: 'Events' }).click()
  await expect(page.getByRole('table', { name: 'Events der Band' })).toContainText(EVENT)

  // Contracts and invoices share one tab
  await page.getByRole('tab', { name: 'Verträge & Rechnungen' }).click()
  await expect(
    page.locator('#section-contracts').getByRole('button', { name: 'Neuer Vertrag' })
  ).toBeVisible()
  await expect(
    page.getByText('Für diese Band gibt es noch keinen Managementvertrag.')
  ).toBeVisible()

  // Invoices of the band's events (the seed bills the Berlin show)
  await expect(page.getByRole('table', { name: 'Rechnungen der Band' })).toContainText(EVENT)

  // Band document: copied into documents/bands/<id>-the-electric-waves/
  await page.getByRole('tab', { name: 'Dokumente' }).click()
  await pickFile('Stageplot.pdf')
  await page.getByRole('button', { name: 'Dateien auswählen' }).click()
  const bandDocs = page.getByRole('table', { name: 'Dokumente der Band' })
  await expect(bandDocs).toContainText('Stageplot.pdf')
  await bandDocs.getByRole('combobox', { name: 'Art von Stageplot.pdf' }).click()
  await page.getByRole('option', { name: 'Stageplot' }).click()
  await expect(page.getByText('Dokument aktualisiert')).toBeVisible()

  // Renaming shows a new name in the list but leaves the file on disk as it is,
  // so the folder stays readable and a rename cannot fail on a locked file
  await bandDocs.getByRole('button', { name: 'Stageplot.pdf umbenennen' }).click()
  const nameField = bandDocs.getByRole('textbox', { name: 'Name von Stageplot.pdf' })
  await nameField.fill('Bühnenplan')
  await nameField.press('Enter')
  await expect(bandDocs).toContainText('Bühnenplan.pdf')
  // The type change above may still show its own toast
  await expect(page.getByText('Dokument aktualisiert').last()).toBeVisible()

  const storage = join(
    await h.app.evaluate(({ app }) => app.getPath('userData')),
    'storage',
    'documents'
  )
  const bandFolder = readdirSync(join(storage, 'bands')).find((name) =>
    name.endsWith('-the-electric-waves')
  )
  expect(bandFolder).toBeTruthy()
  expect(existsSync(join(storage, 'bands', bandFolder!, 'Stageplot.pdf'))).toBe(true)

  // Event document: shown on the band page under "Aus Events"
  await page.getByRole('tab', { name: 'Events' }).click()
  await page.getByRole('table', { name: 'Events der Band' }).getByText(EVENT).click()
  await page.getByRole('tab', { name: 'Dokumente' }).click()
  await pickFile('Vertrag Berlin.pdf')
  await page.getByRole('button', { name: 'Dateien auswählen' }).click()
  await expect(page.getByRole('table', { name: 'Dokumente', exact: true })).toContainText(
    'Vertrag Berlin.pdf'
  )
  // D1: the band's own documents are shown read-only on the gig as well, by their new name
  await expect(page.getByRole('region', { name: 'Dokumente der Band' })).toContainText(
    'Bühnenplan.pdf'
  )
  const eventFolder = readdirSync(join(storage, 'events')).find((name) =>
    name.includes('the-electric-waves-berlin-tour')
  )
  expect(eventFolder).toMatch(/^\d+-\d{4}-\d{2}-\d{2}-the-electric-waves-berlin-tour$/)

  // Back to the band (history), its documents tab lists the event's file below the band's
  // own documents, labelled with the event it comes from. The band's own file is listed once.
  await page.getByRole('button', { name: 'Zurück', exact: true }).click()
  await page.getByRole('tab', { name: 'Dokumente' }).click()
  const combined = page.getByRole('region', { name: 'Dokumente aus Events' })
  await expect(combined).toContainText('Vertrag Berlin.pdf')
  await expect(combined).toContainText(EVENT)
  // The band's own file is the renamed one now; it is listed once, not twice
  await expect(combined).not.toContainText('Bühnenplan.pdf')
  await expect(page.getByText('Bühnenplan.pdf')).toHaveCount(1)

  // D1: with files present, both filters are usable (the narrowing itself is unit-tested;
  // Radix animates its popup, which makes an e2e click on an option flaky)
  await expect(combined.getByRole('combobox', { name: 'Nach Kategorie filtern' })).toBeEnabled()
  await expect(combined.getByRole('combobox', { name: 'Nach Event filtern' })).toBeEnabled()

  // Deleting moves the file to the OS trash: the row goes and the file leaves the
  // documents folder. That it stays recoverable is `shell.trashItem` in the router;
  // the unit tests cover the split (path handed over before the row is removed).
  // The row is found by its shown name, which the rename above changed.
  await bandDocs.getByRole('button', { name: 'Bühnenplan.pdf löschen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click()
  await expect(bandDocs).toBeHidden()
  // The OS trash finishes on its own time, shortly after the row is gone
  await expect
    .poll(() => existsSync(join(storage, 'bands', bandFolder!, 'Stageplot.pdf')), {
      timeout: 15000
    })
    .toBe(false)
})

test('a tab that does not exist is dropped, and leaving an event being edited asks first', async () => {
  const { page } = h
  await page.getByRole('link', { name: 'Bands' }).first().click()
  await page.locator('tr', { hasText: BAND }).first().click()
  await expect(page.getByRole('heading', { name: BAND })).toBeVisible()

  // E-Mails are part of Dokumente now: an older link to them opens that tab
  await page.goto(`${page.url().replace(/\?.*$/, '')}?tab=mails`)
  await expect(page.getByRole('tab', { name: 'Dokumente' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  // A tab that does not exist shows Übersicht
  await page.goto(`${page.url().replace(/\?.*$/, '')}?tab=gibtsnicht`)
  await expect(page.getByRole('tab', { name: 'Übersicht' })).toHaveAttribute(
    'aria-selected',
    'true'
  )

  await page.getByRole('tab', { name: 'Events' }).click()
  await page.getByRole('table', { name: 'Events der Band' }).getByText(EVENT).click()
  await expect(page.getByRole('heading', { name: EVENT })).toBeVisible()
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click()
  await expect(page.getByText('Bearbeitungsmodus – Änderungen in allen Tabs')).toBeVisible()

  // Switching tabs keeps the edit; leaving the event asks first
  await page.getByRole('tab', { name: 'Geld' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Alle Events' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Änderungen verwerfen?')
  await dialog.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(page.getByRole('heading', { name: EVENT })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Alles speichern' })).toBeVisible()

  await page.getByRole('button', { name: 'Alle Events' }).click()
  await dialog.getByRole('button', { name: 'Verwerfen' }).click()
  await expect(page.getByRole('heading', { name: EVENT })).toBeHidden()
})

test('a new band can create its company from the Firma picker', async () => {
  const { page } = h
  await page.getByRole('link', { name: 'Bands' }).first().click()
  await page.getByRole('button', { name: '+ Neue Band' }).click()
  const sheet = page.getByRole('dialog', { name: 'Neue Band anlegen' })
  await sheet.getByLabel('Name').first().fill('Die Testklänge')

  // Type a company that does not exist yet and create it from the picker
  await sheet.getByRole('combobox', { name: 'Firma' }).first().click()
  await page.getByPlaceholder('Firma suchen…').fill('Klangwerk Testfirma')
  await page.getByRole('option', { name: 'Neue Firma anlegen: „Klangwerk Testfirma“' }).click()
  const quick = page.getByRole('dialog', { name: 'Neue Firma anlegen' })
  await expect(quick.getByLabel('Firmenname *')).toHaveValue('Klangwerk Testfirma')
  await quick.getByLabel('Stadt').fill('Leipzig')
  await quick.getByRole('button', { name: 'Anlegen', exact: true }).click()
  await expect(quick).toHaveCount(0)

  // Chosen in the picker, and the band form is still open (its submit did not fire)
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('combobox', { name: 'Firma' }).first()).toHaveText(
    'Klangwerk Testfirma'
  )
  await sheet.getByRole('button', { name: 'Anlegen', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.locator('tr', { hasText: 'Die Testklänge' })).toBeVisible()
})

test('closing a changed form asks before the input is lost', async () => {
  const { page } = h
  await page.getByRole('link', { name: 'Bands' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Neue Band anlegen' })
  const ask = page.getByRole('dialog', { name: 'Änderungen verwerfen?' })

  // Nothing typed: Esc closes without asking
  await page.getByRole('button', { name: '+ Neue Band' }).click()
  await expect(sheet).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(ask).toHaveCount(0)

  // Typed: Esc asks, and "Abbrechen" keeps the form with its input
  await page.getByRole('button', { name: '+ Neue Band' }).click()
  await sheet.getByLabel('Name').first().fill('Die Halbfertigen')
  await page.keyboard.press('Escape')
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(ask).toHaveCount(0)
  await expect(sheet.getByLabel('Name').first()).toHaveValue('Die Halbfertigen')

  // "Verwerfen" closes it, and nothing was saved
  await page.keyboard.press('Escape')
  await ask.getByRole('button', { name: 'Verwerfen' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.locator('tr', { hasText: 'Die Halbfertigen' })).toHaveCount(0)

  // The form's own "Abbrechen" closes without asking
  await page.getByRole('button', { name: '+ Neue Band' }).click()
  await sheet.getByLabel('Name').first().fill('Die Halbfertigen')
  await sheet.getByRole('button', { name: 'Abbrechen', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await expect(ask).toHaveCount(0)
})
