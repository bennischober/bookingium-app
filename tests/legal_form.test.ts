// Legal form, VAT regime and country of an own company: labels per country, the small-business
// note set on every new invoice, and the e-invoice check refusing VAT from a small business.
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { InvoiceService } from '../src/main/services/InvoiceService'
import { CompanyService } from '../src/main/services/CompanyService'
import {
  defaultVatRate,
  legalFormOptions,
  registerLabels,
  representativesLabel,
  smallBusinessNote,
  vatIdLabel
} from '../src/main/einvoice/legal'
import { prepareEInvoice } from '../src/main/einvoice/prepare'
import { invoice, party } from './helpers/einvoiceFixtures'
import { setupTestDb } from './helpers/setup'

setupTestDb()

describe('legal labels per country', () => {
  it('speaks German by default and Austrian for AT', () => {
    expect(registerLabels('DE', 'gmbh', 'de')).toEqual({ number: 'HR-Nr', court: 'Amtsgericht' })
    expect(registerLabels('', 'ev', 'de')).toEqual({ number: 'VR-Nr', court: 'Amtsgericht' })
    expect(registerLabels('AT', 'gmbh', 'de')).toEqual({
      number: 'FN',
      court: 'Firmenbuchgericht'
    })
    expect(registerLabels('at', 'ev', 'de')).toEqual({ number: 'ZVR-Zahl', court: '' })
    expect(vatIdLabel('AT', 'de')).toBe('UID-Nr.')
    expect(vatIdLabel('DE', 'de')).toBe('USt-IdNr.')
    expect(representativesLabel('ag', 'de')).toBe('Vorstand')
    expect(representativesLabel('sole_trader', 'de')).toBe('Inhaber/in')
    expect(representativesLabel('', 'en')).toBe('Represented by')
  })

  it('offers no UG in Austria and names OG/GesbR there', () => {
    const at = legalFormOptions('AT')
    expect(at.some((option) => option.value === 'ug')).toBe(false)
    expect(at.find((option) => option.value === 'ohg')?.label).toBe('OG')
    expect(legalFormOptions('DE').find((option) => option.value === 'gbr')?.label).toBe('GbR')
  })

  it('picks the default VAT rate and the small-business note', () => {
    expect(defaultVatRate('DE', 'regular')).toBe(19)
    expect(defaultVatRate('AT', 'regular')).toBe(20)
    expect(defaultVatRate('AT', 'small_business')).toBe(0)
    expect(smallBusinessNote('DE')).toContain('§ 19 UStG')
    expect(smallBusinessNote('AT')).toContain('§ 6 Abs. 1 Z 27 UStG')
    expect(smallBusinessNote('CH')).toBe('')
  })
})

describe('small business in the e-invoice check', () => {
  const seller = party({ vatRegime: 'small_business', vatId: '', legalForm: 'sole_trader' })
  const exemptLine = {
    description: 'Gage Konzert',
    quantity: 1,
    unit: 'service',
    unitPriceNet: 3000,
    taxRate: 0,
    taxCode: 'exempt' as const
  }

  it('refuses a line with VAT', () => {
    const result = prepareEInvoice(invoice({ seller }))
    expect(result.missing).toContain('Kleinunternehmer: keine Position mit MwSt. (steuerfrei, 0 %)')
  })

  it('passes exempt lines and takes the § 19 note as exemption reason', () => {
    const result = prepareEInvoice(invoice({ seller, lines: [exemptLine] }))
    expect(result.missing).toEqual([])
    expect(result.prepared?.vatGroups[0].exemptionReason).toContain('§ 19 UStG')
  })
})

describe('small business invoices', () => {
  it('get the note of their country on create, a typed note wins', async () => {
    const companies = container.resolve(CompanyService)
    const invoices = container.resolve(InvoiceService)
    const company = await companies.createCompany({
      name: 'Muster Kultur',
      taxNumber: '12712063600',
      legalForm: 'sole_trader',
      vatRegime: 'small_business',
      representatives: 'Max Beispiel',
      address: { street: 'Musterstraße', zipCode: '5730', city: 'Mittersill', countryCode: 'AT' }
    })
    const line = {
      description: 'A',
      quantity: 1,
      unitPriceNet: 100,
      taxRate: 0,
      taxCode: 'exempt' as const
    }

    const plain = await invoices.createInvoice({ companyId: company.id, lineItems: [line] })
    expect(plain.reverse_charge_note).toBe(smallBusinessNote('AT'))
    const issuer = (await invoices.getInvoicePrintData(plain.id))?.issuerSnapshot
    expect(issuer?.vat_regime).toBe('small_business')
    expect(issuer?.representatives).toBe('Max Beispiel')

    const typed = await invoices.createInvoice({
      companyId: company.id,
      reverseChargeNote: 'Eigener Hinweis',
      lineItems: [line]
    })
    expect(typed.reverse_charge_note).toBe('Eigener Hinweis')
  })
})
