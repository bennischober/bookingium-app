// Own events (Eigenveranstaltung): duties and collecting society per country, the withholding
// tax on foreign acts, acts as events with the promoter's checklist, and the budget summary.
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { ProductionService } from '../src/main/services/ProductionService'
import { CompanyService } from '../src/main/services/CompanyService'
import { BandService } from '../src/main/services/BandService'
import { OpenItemsService } from '../src/main/services/OpenItemsService'
import { SearchService } from '../src/main/services/SearchService'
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

  it('counts duties due within a week for the dashboard and finds the event in search', async () => {
    const { service, id } = await setup()
    const dueOn = (today: string) => service.list(today).find((entry) => entry.id === id)!.dueTasks
    expect(dueOn('2000-01-01')).toBe(0)
    service.saveTask({
      productionId: id,
      title: 'Bühne',
      category: 'other',
      dueDate: '2000-01-08',
      notes: ''
    })
    expect(dueOn('2000-01-01')).toBe(1) // seven days ahead counts
    expect(dueOn('1999-12-31')).toBe(0)
    const task = service.get(id).tasks.find((entry) => entry.title === 'Bühne')!
    service.setTaskDone(task.id, true)
    expect(dueOn('2000-01-01')).toBe(0)

    const found = await container.resolve(SearchService).search('Summer Sound')
    expect(found.results.some((result) => result.type === 'production' && result.id === id)).toBe(
      true
    )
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

  it('keeps passes, helper shifts and ticket reports, and guards shorter days', async () => {
    const { service, id, bandId } = await setup()
    const eventId = service.addAct({
      productionId: id,
      bandId,
      date: '2027-07-17',
      stageId: null,
      setStart: null,
      setEnd: null,
      fee: 1000
    })
    service.savePass({ productionId: id, eventId, name: 'Max Muster', kind: 'crew', date: null })
    service.savePass({
      productionId: id,
      eventId: null,
      name: 'Erika Beispiel',
      kind: 'press',
      date: '2027-07-16'
    })
    const passId = service.get(id).passes.find((pass) => pass.name === 'Max Muster')!.id
    service.setPassIssued(passId, true)
    service.saveShift({
      productionId: id,
      date: '2027-07-16',
      start: '18:00',
      end: '22:00',
      area: 'Einlass',
      needed: 3,
      helpers: ['Anna Muster']
    })
    service.saveTicketReport({
      productionId: id,
      reportDate: '2027-06-01',
      sold: 400,
      revenue: 12000,
      note: ''
    })
    service.saveTicketReport({
      productionId: id,
      reportDate: '2027-06-08',
      sold: 450,
      revenue: 13500,
      note: ''
    })
    // A second report on the same day replaces it
    service.saveTicketReport({
      productionId: id,
      reportDate: '2027-06-08',
      sold: 520,
      revenue: 15600,
      note: ''
    })

    const production = service.get(id)
    expect(production.passes.find((pass) => pass.id === passId)).toMatchObject({
      eventId,
      issued: true
    })
    expect(production.shifts[0]).toMatchObject({
      area: 'Einlass',
      needed: 3,
      helpers: ['Anna Muster']
    })
    expect(production.tickets.map((report) => report.sold)).toEqual([520, 400])
    expect(production.summary.ticketRevenue).toBe(15600)
    // Tickets are one budget row: plan typed on the event, actual from the latest report
    service.update({ id, ticketPlan: 20000 })
    expect(service.get(id).summary).toMatchObject({
      ticketPlan: 20000,
      incomePlanned: 20000,
      incomeActual: 15600,
      resultPlanned: 19000
    })

    expect(() => service.update({ id, endDate: '2027-07-16' })).toThrow(/Acts/)
    expect(() => service.update({ id, startDate: '2027-07-17' })).toThrow(/Acts|Helferschichten/)
    expect(() => service.update({ id, endDate: '2027-07-15' })).toThrow()
    service.update({ id, endDate: '2027-07-18', capacity: 1500 })
    expect(service.get(id)).toMatchObject({ endDate: '2027-07-18', capacity: 1500 })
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
