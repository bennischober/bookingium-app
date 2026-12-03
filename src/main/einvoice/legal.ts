// What an own company's legal form, VAT regime and country mean for its invoices: the labels of
// its register and tax lines, who it is represented by, its default VAT rate and the note a
// small business must print. Pure - shared by main (invoice create, e-invoice check) and renderer.
// Germany is the default; Austria is covered so an Austrian user gets the right words.
import type { LegalForm, VatRegime } from '../api/schemas/company.schema'
import { countryCodeOf } from './codes'

type Lang = 'de' | 'en'

const isAustria = (countryCode: string | null | undefined): boolean =>
  (countryCode ?? '').toUpperCase() === 'AT'

const LEGAL_FORM_LABELS: Record<Exclude<LegalForm, ''>, { de: string; at?: string }> = {
  gmbh: { de: 'GmbH' },
  ug: { de: 'UG (haftungsbeschränkt)' },
  ag: { de: 'AG' },
  gmbh_co_kg: { de: 'GmbH & Co. KG' },
  kg: { de: 'KG' },
  ohg: { de: 'OHG', at: 'OG' },
  gbr: { de: 'GbR', at: 'GesbR' },
  ev: { de: 'Verein (e. V.)', at: 'Verein' },
  sole_trader: { de: 'Einzelunternehmen (auch e. K.)', at: 'Einzelunternehmen (auch e. U.)' },
  other: { de: 'Andere' }
}

/** The legal forms to pick from for a company in this country, in a sensible order */
export function legalFormOptions(
  countryCode: string | null | undefined
): Array<{ value: Exclude<LegalForm, ''>; label: string }> {
  const at = isAustria(countryCode)
  return (Object.keys(LEGAL_FORM_LABELS) as Array<Exclude<LegalForm, ''>>)
    .filter((form) => !(at && form === 'ug')) // no UG in Austria
    .map((form) => ({
      value: form,
      label: (at && LEGAL_FORM_LABELS[form].at) || LEGAL_FORM_LABELS[form].de
    }))
}

/** The label before the representatives on an invoice ("Geschäftsführer: …") */
export function representativesLabel(legalForm: string, lang: Lang): string {
  const labels: Record<string, [string, string]> = {
    gmbh: ['Geschäftsführung', 'Managing directors'],
    ug: ['Geschäftsführung', 'Managing directors'],
    gmbh_co_kg: ['Geschäftsführung', 'Managing directors'],
    ag: ['Vorstand', 'Executive board'],
    ev: ['Vorstand', 'Board'],
    sole_trader: ['Inhaber/in', 'Owner'],
    kg: ['Gesellschafter', 'Partners'],
    ohg: ['Gesellschafter', 'Partners'],
    gbr: ['Gesellschafter', 'Partners']
  }
  const [de, en] = labels[legalForm] ?? ['Vertreten durch', 'Represented by']
  return lang === 'de' ? de : en
}

/**
 * Labels of the register number and its court: Handelsregister/Vereinsregister in Germany,
 * Firmenbuch/ZVR in Austria. `court` is '' where none is printed (Austrian ZVR-Zahl)
 */
export function registerLabels(
  countryCode: string | null | undefined,
  legalForm: string,
  lang: Lang
): { number: string; court: string } {
  if (lang === 'en') return { number: 'Register no.', court: 'Register court' }
  const club = legalForm === 'ev'
  if (isAustria(countryCode)) {
    return club ? { number: 'ZVR-Zahl', court: '' } : { number: 'FN', court: 'Firmenbuchgericht' }
  }
  return club
    ? { number: 'VR-Nr', court: 'Amtsgericht' }
    : { number: 'HR-Nr', court: 'Amtsgericht' }
}

/** Label of the VAT id: USt-IdNr. in Germany, UID-Nr. in Austria */
export function vatIdLabel(countryCode: string | null | undefined, lang: Lang): string {
  if (lang === 'en') return 'VAT ID'
  return isAustria(countryCode) ? 'UID-Nr.' : 'USt-IdNr.'
}

/** The note a small business prints instead of VAT; '' outside Germany and Austria */
export function smallBusinessNote(countryCode: string | null | undefined): string {
  const code = (countryCode ?? '').toUpperCase()
  if (code === 'AT') return 'Umsatzsteuerbefreit – Kleinunternehmer gemäß § 6 Abs. 1 Z 27 UStG'
  if (code === 'DE' || code === '') return 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.'
  return ''
}

export const isSmallBusiness = (vatRegime: string | null | undefined): boolean =>
  vatRegime === ('small_business' satisfies VatRegime)

/** Standard VAT rate of a new invoice line: 0 for a small business, 20 in Austria, else 19 */
export function defaultVatRate(
  countryCode: string | null | undefined,
  vatRegime: string | null | undefined
): number {
  if (isSmallBusiness(vatRegime)) return 0
  return isAustria(countryCode) ? 20 : 19
}

/** The legal labels of an invoice's issuer, from its snapshot (country code or country name) */
export function issuerLegalLabels(
  issuer: { countryCode: string; country: string; legalForm: string },
  lang: Lang
): { vatId: string; registerNumber: string; registerCourt: string; representatives: string } {
  const country = countryCodeOf(issuer.countryCode, issuer.country) ?? ''
  const register = registerLabels(country, issuer.legalForm, lang)
  return {
    vatId: vatIdLabel(country, lang),
    registerNumber: register.number,
    registerCourt: register.court,
    representatives: representativesLabel(issuer.legalForm, lang)
  }
}
