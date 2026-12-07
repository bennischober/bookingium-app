// An own event's folder sorted by act: by the band in the path, the file name or the text
import 'reflect-metadata'
import { describe, it, expect, afterAll } from 'vitest'
import { container } from 'tsyringe'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { bandOfFile } from '../src/main/production/sortFolder'
import { ProductionService } from '../src/main/services/ProductionService'
import { CompanyService } from '../src/main/services/CompanyService'
import { BandService } from '../src/main/services/BandService'
import { setupTestDb } from './helpers/setup'

setupTestDb()

const root = mkdtempSync(join(tmpdir(), 'production-folder-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('bandOfFile', () => {
  const bands = [
    { bandId: 1, bandName: 'Die Beispiele', eventId: 10 },
    { bandId: 2, bandName: 'Beispiele Deluxe', eventId: null },
    { bandId: 3, bandName: 'Muster', eventId: 11 }
  ]

  it('finds the act in the path, written any way', () => {
    expect(bandOfFile({ path: 'Acts/die_beispiele/Vertrag.pdf' }, bands)?.bandId).toBe(1)
    expect(bandOfFile({ path: 'Rechnung DIE-BEISPIELE 2027.pdf' }, bands)?.bandId).toBe(1)
  })

  it('prefers an act over another band, then the longer name', () => {
    expect(bandOfFile({ path: 'Die Beispiele Deluxe Vertrag.pdf' }, bands)?.bandId).toBe(1)
    expect(bandOfFile({ path: 'Vertrag.pdf', text: 'Muster Orchester' }, bands)?.bandId).toBe(3)
  })

  it('reads the text only when the path names nobody', () => {
    expect(bandOfFile({ path: 'Vertrag.pdf' }, bands)).toBeNull()
    expect(
      bandOfFile({ path: 'Vertrag.pdf', text: 'Künstler: Die Beispiele' }, bands)?.bandId
    ).toBe(1)
  })
})

describe('ProductionService.sortFolder', () => {
  it('sorts files by act, offers stored bands as new acts, lists the rest', async () => {
    const company = await container.resolve(CompanyService).createCompany({ name: 'Ordner GbR' })
    const bands = container.resolve(BandService)
    const act = await bands.createBand({ name: 'Ordnerband Eins', companyId: company.id })
    const other = await bands.createBand({ name: 'Ordnerband Zwei', companyId: company.id })
    const service = container.resolve(ProductionService)
    const id = service.create({
      name: 'Ordner Fest',
      startDate: '2027-08-06',
      endDate: '2027-08-07'
    })
    const eventId = service.addAct({ productionId: id, bandId: act.id, date: '2027-08-06' })

    mkdirSync(join(root, 'Ordnerband Eins'))
    writeFileSync(join(root, 'Ordnerband Eins', 'Vertrag.txt'), 'Vertrag')
    writeFileSync(join(root, 'Rechnung.txt'), 'Rechnung von Ordnerband Zwei an euch')
    writeFileSync(join(root, 'Genehmigung.txt'), 'Ordnungsamt')

    const sorted = await service.sortFolder(id, [root])
    expect(sorted.acts).toEqual([
      expect.objectContaining({
        eventId,
        bandName: 'Ordnerband Eins',
        paths: [expect.stringContaining('Vertrag.txt')]
      })
    ])
    expect(sorted.newBands).toEqual([expect.objectContaining({ bandId: other.id, eventId: null })])
    expect(sorted.unmatched.map((file) => file.name)).toEqual(['Genehmigung.txt'])
  })
})
