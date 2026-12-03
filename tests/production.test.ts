// Own events (Eigenveranstaltung): duties and collecting society per country, the withholding
// tax on foreign acts, acts as events with the promoter's checklist, and the budget summary.
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { ProductionService } from '../src/main/services/ProductionService'
import { CompanyService } from '../src/main/services/CompanyService'
import { BandService } from '../src/main/services/BandService'
import { OpenItemsService } from '../src/main/services/OpenItemsService'
import {
  applicableChecks,
  rightsSocietyOf,
  taskPresets,
  withholdingCents
} from '../src/main/production/obligations'
import {
  clock,
  daysOf,
  hourRange,
  overlapping,
  placedActs
} from '../src/renderer/src/components/production/timetable'
import { setupTestDb } from './helpers/setup'

setupTestDb()

describe('obligations per country', () => {
  it('picks the collecting society', () => {
    expect(rightsSocietyOf('DE')).toBe('gema')
    expect(rightsSocietyOf('')).toBe('gema')
    expect(rightsSocietyOf('at')).toBe('akm')
    expect(rightsSocietyOf('CH')).toBe('suisa')
    expect(rightsSocietyOf('FR')).toBe('none')
  })

  it('starts German events with GEMA, KSK and § 50a at their legal dates', () => {
    const tasks = taskPresets('DE', '2027-07-16', '2027-07-18')
    const due = (part: string) => tasks.find((task) => task.title.includes(part))?.dueDate
    expect(due('GEMA: Event')).toBe('2027-07-02')
    expect(due('KSK')).toBe('2028-03-31')
    expect(due('§ 50a')).toBe('2027-10-10')
    expect(tasks.some((task) => task.title.includes('AKM'))).toBe(false)
  })

  it('starts Austrian events with AKM and § 99, without KSK', () => {
    const tasks = taskPresets('AT', '2027-12-30', '2027-12-31')
    expect(tasks.some((task) => task.title.includes('AKM: Event'))).toBe(true)
    expect(tasks.find((task) => task.title.includes('§ 99'))?.dueDate).toBe('2028-01-15')
    expect(tasks.some((task) => task.title.includes('KSK'))).toBe(false)
  })

  it('withholds tax from foreign acts only', () => {
    expect(withholdingCents('DE', 100000, false)).toBeNull()
    expect(withholdingCents('DE', 25000, true)).toBeNull() // 250 € Freigrenze
    expect(withholdingCents('DE', 100000, true)).toBe(15825)
    expect(withholdingCents('AT', 100000, true)).toBe(20000)
    expect(applicableChecks(false)).not.toContain('withholding')
    expect(applicableChecks(true)).toContain('withholding')
  })
})

describe('ProductionService', () => {
  async function setup() {
    const companies = container.resolve(CompanyService)
    await companies.createCompany({
      name: 'Muster Kultur e. V.',
      legalForm: 'ev',
      isDefaultForInvoicing: true,
      address: { street: 'Musterweg', zipCode: '5730', city: 'Mittersill', countryCode: 'AT' }
    })
    const bandCompany = await companies.createCompany({ name: 'Beispiel Band GbR' })
    const bands = container.resolve(BandService)
    const band = await bands.createBand({ name: 'Beispielband', companyId: bandCompany.id })
    const service = container.resolve(ProductionService)
    const id = service.create({
      name: 'Summer Sound',
      startDate: '2027-07-16',
      endDate: '2027-07-17'
    })
    return { service, id, bandId: band.id }
  }

  it('starts an event with the organizer country’s duties, society and a main stage', async () => {
    const { service, id } = await setup()
    const production = service.get(id)
    expect(production.country).toBe('AT')
    expect(production.rightsSociety).toBe('akm')
    expect(production.stages.map((stage) => stage.name)).toEqual(['Hauptbühne'])
    expect(production.tasks.some((task) => task.title.includes('AKM'))).toBe(true)
  })

  it('books acts as events with the promoter checklist, outside the agency open points', async () => {
    const { service, id, bandId } = await setup()
    const stageId = service.get(id).stages[0].id
    const eventId = service.addAct({
      productionId: id,
      bandId,
      date: '2027-07-16',
      stageId,
      setStart: '20:00',
      setEnd: '21:15',
      fee: 2000
    })
    service.setActCheck({ eventId, item: 'rider', done: true })
    service.saveBudgetLine({
      productionId: id,
      kind: 'income',
      label: 'Tickets',
      planned: 10000,
      actual: null
    })
    service.saveBudgetLine({
      productionId: id,
      kind: 'expense',
      label: 'PA',
      planned: 3000,
      actual: 3200
    })

    const production = service.get(id)
    const act = production.acts[0]
    expect(act).toMatchObject({
      bandName: 'Beispielband',
      setStart: '20:00',
      fee: 2000,
      withholding: null
    })
    expect(act.done).toEqual(['rider'])
    expect(act.open).not.toContain('rider')
    expect(act.open).not.toContain('withholding')
    expect(production.summary).toMatchObject({
      fees: 2000,
      resultPlanned: 5000,
      expenseActual: 3200
    })

    const openItems = await container.resolve(OpenItemsService).list(eventId, '2027-08-01')
    expect(openItems).toEqual([])
    expect(() => service.delete(id)).toThrow(/Acts/)
  })
})

describe('timetable geometry', () => {
  const act = (eventId: number, setStart: string, setEnd: string, stageId = 1) => ({
    eventId,
    bandId: 1,
    bandName: `Band ${eventId}`,
    date: '2027-07-16',
    status: 'confirmed',
    stageId,
    setStart,
    setEnd,
    fee: null,
    foreignTaxResident: false,
    withholding: null,
    done: [],
    open: []
  })

  it('runs sets past midnight and finds clashes on one stage only', () => {
    const placed = placedActs(
      [act(1, '23:30', '00:45'), act(2, '00:30', '01:30'), act(3, '00:30', '01:30', 2)],
      '2027-07-16'
    )
    expect(placed[0]).toMatchObject({ start: 23 * 60 + 30, end: 24 * 60 + 45 })
    expect([...overlapping(placed)].sort()).toEqual([1, 2])
    expect(hourRange(placed)).toEqual({ from: 22, to: 27 })
    expect(clock(24 * 60 + 45)).toBe('00:45')
    expect(daysOf('2027-07-16', '2027-07-18')).toEqual(['2027-07-16', '2027-07-17', '2027-07-18'])
  })
})
