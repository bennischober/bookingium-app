import { injectable, inject } from 'tsyringe'
import { ReportRepository } from '../repositories/ReportRepository'
import { yearReport } from '../report/yearReport'
import { kskList, kskTotals } from '../report/kskList'
import { fromCents } from '../einvoice/amounts'
import type { ListTable } from './ExportService'

/** The Auswertung: shows, fees and invoices of a year */
@injectable()
export class ReportService {
  constructor(@inject(ReportRepository) private reports: ReportRepository) {}

  year(year: number) {
    return yearReport(year, this.reports.showsOfYear(year), this.reports.invoicesOfYear(year))
  }

  /** Fees to artists for the KSK, and what each own company reports */
  ksk(year: number) {
    const rows = kskList(year, this.reports.kskReceipts(), this.reports.kskActs(year))
    return { rows, totals: kskTotals(rows) }
  }

  /** The same as a file */
  kskTable(year: number): ListTable {
    return {
      name: `KSK-Jahresliste ${year}`,
      columns: [
        { header: 'Eigene Firma' },
        { header: 'Datum', kind: 'date' },
        { header: 'Name' },
        { header: 'Beleg / Zahlung an' },
        { header: 'Honorar netto (EUR)', kind: 'money' },
        { header: 'Meldepflichtig' }
      ],
      rows: this.ksk(year).rows.map((row) => [
        row.companyName,
        new Date(`${row.date}T00:00:00Z`),
        row.artist,
        row.detail,
        row.feeCents === null ? null : fromCents(row.feeCents),
        row.exempt ? 'nein' : 'ja'
      ])
    }
  }

  years() {
    return this.reports.years()
  }
}
