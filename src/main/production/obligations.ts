// What a promoter has to do, by country: the duties an own event starts with (permits, music
// rights, taxes, insurance), the collecting society, which act checks apply and the withholding
// tax on a foreign act's fee. Pure - shared by main and renderer.
// Deadlines are given only where the law fixes them; the rest are suggestions the user moves.
import type { ActCheck, RightsSociety, TaskCategory } from '../api/schemas/production.schema'
import { ActCheck as ActCheckEnum } from '../api/schemas/production.schema'

export type TaskPreset = { title: string; category: TaskCategory; dueDate: string | null }

const addDays = (iso: string, days: number): string => {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Day `day` of the month after `iso`'s month */
const nextMonthDay = (iso: string, day: number): string => {
  const [year, month] = iso.split('-').map(Number)
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 }
  return `${next.y}-${String(next.m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Day 10 after the end of `iso`'s calendar quarter (§ 50a: Anmeldung bis zum 10. danach) */
const afterQuarter = (iso: string): string => {
  const [year, month] = iso.split('-').map(Number)
  const quarterEnd = Math.ceil(month / 3) * 3
  return nextMonthDay(`${year}-${String(quarterEnd).padStart(2, '0')}-01`, 10)
}

const country = (code: string | null | undefined): string => (code ?? '').toUpperCase() || 'DE'

/** The collecting society of the promoter's country */
export function rightsSocietyOf(countryCode: string | null | undefined): RightsSociety {
  const code = country(countryCode)
  if (code === 'DE') return 'gema'
  if (code === 'AT') return 'akm'
  if (code === 'CH') return 'suisa'
  return 'none'
}

/** The duties an own event starts with, for the promoter's country */
export function taskPresets(
  countryCode: string | null | undefined,
  startDate: string,
  endDate: string
): TaskPreset[] {
  const code = country(countryCode)
  const before = (days: number) => addDays(startDate, -days)
  const insurance: TaskPreset = {
    title: 'Veranstalterhaftpflicht abschließen bzw. prüfen',
    category: 'insurance',
    dueDate: before(56)
  }
  const cancellation: TaskPreset = {
    title: 'Ausfallversicherung (optional)',
    category: 'insurance',
    dueDate: before(84)
  }
  if (code === 'DE') {
    return [
      {
        title: 'Veranstaltungsanzeige bzw. -genehmigung bei Gemeinde/Ordnungsamt',
        category: 'permit',
        dueDate: before(56)
      },
      {
        title: 'Sicherheitskonzept (nach Landesrecht und Besucherzahl)',
        category: 'safety',
        dueDate: before(42)
      },
      {
        title: 'Gestattung für den Ausschank (§ 12 GastG)',
        category: 'permit',
        dueDate: before(28)
      },
      { title: 'GEMA: Event anmelden', category: 'rights', dueDate: before(14) },
      { title: 'GEMA: Musikfolgen der Acts einreichen', category: 'rights', dueDate: null },
      insurance,
      cancellation,
      {
        title: 'Künstlersozialabgabe: Gagen an die KSK melden',
        category: 'tax',
        dueDate: `${Number(endDate.slice(0, 4)) + 1}-03-31`
      },
      {
        title: '§ 50a EStG: Steuer der ausländischen Acts anmelden und abführen',
        category: 'tax',
        dueDate: afterQuarter(endDate)
      }
    ]
  }
  if (code === 'AT') {
    return [
      {
        title: 'Anmeldung bzw. Bewilligung nach dem Veranstaltungsgesetz des Landes',
        category: 'permit',
        dueDate: before(56)
      },
      {
        title: 'Sicherheitskonzept und behördliche Auflagen',
        category: 'safety',
        dueDate: before(42)
      },
      { title: 'AKM: Event anmelden', category: 'rights', dueDate: before(14) },
      {
        title: 'AKM: Programme (Setlisten) der Acts einreichen',
        category: 'rights',
        dueDate: null
      },
      {
        title: 'Vergnügungs- bzw. Lustbarkeitsabgabe der Gemeinde prüfen',
        category: 'tax',
        dueDate: before(28)
      },
      insurance,
      cancellation,
      {
        title: 'Abzugsteuer § 99 EStG für ausländische Acts abführen',
        category: 'tax',
        dueDate: nextMonthDay(endDate, 15)
      }
    ]
  }
  const society = rightsSocietyOf(code)
  return [
    { title: 'Behördliche Veranstaltungsgenehmigung', category: 'permit', dueDate: before(56) },
    { title: 'Sicherheitskonzept', category: 'safety', dueDate: before(42) },
    ...(society === 'suisa'
      ? [{ title: 'SUISA: Event melden', category: 'rights' as const, dueDate: before(14) }]
      : []),
    insurance,
    cancellation
  ]
}

/** The checks that apply to an act: the withholding tax only to an act living abroad */
export function applicableChecks(foreignTaxResident: boolean): ActCheck[] {
  return ActCheckEnum.options.filter((item) => item !== 'withholding' || foreignTaxResident)
}

/**
 * Withholding tax on a foreign act's fee in cents, null when none applies.
 * DE § 50a EStG: 15 % plus 5.5 % Soli on it (15.825 %), nothing up to 250 € per show.
 * AT § 99 EStG: 20 %.
 * shortcut: gross fee only, no net agreement (gross-up), no expense deduction and no double tax
 * treaty exemption; upgrade when an act brings a Freistellungsbescheinigung or a net deal.
 */
export function withholdingCents(
  countryCode: string | null | undefined,
  feeCents: number | null,
  foreignTaxResident: boolean
): number | null {
  if (!foreignTaxResident || feeCents === null || feeCents <= 0) return null
  const code = country(countryCode)
  if (code === 'DE') return feeCents <= 25000 ? null : Math.round(feeCents * 0.15825)
  if (code === 'AT') return Math.round(feeCents * 0.2)
  return null
}
