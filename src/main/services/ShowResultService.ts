import { inject, injectable } from 'tsyringe'
import { ShowResultRepository } from '../repositories/ShowResultRepository'
import { SettlementRepository } from '../repositories/SettlementRepository'
import { TripService } from './TripService'
import { computeSettlement, gageInEuroCents } from '../settlement/settlement'
import { showResult, type ResultCost } from '../report/showResult'
import { SettlementInputSchema } from '../api/schemas/settlement.schema'
import type {
  CostTargetsDto,
  ShowResultDto,
  ShowResultInput
} from '../api/schemas/show_result.schema'

/** Ergebnis: what a show or tour brings in after commissions, trips and receipts */
@injectable()
export class ShowResultService {
  constructor(
    @inject(ShowResultRepository) private repository: ShowResultRepository,
    @inject(SettlementRepository) private settlements: SettlementRepository,
    @inject(TripService) private trips: TripService
  ) {}

  get(scope: ShowResultInput): ShowResultDto {
    const shows = this.repository.shows(scope)
    const eventIds = shows.map((show) => show.id)
    const tour = 'tour' in scope ? scope.tour : ''
    const contracts = new Map(
      [...new Set(shows.map((show) => show.bandId))].map((id) => [
        id,
        this.settlements.contractOfBand(id)
      ])
    )
    const costs: ResultCost[] = [
      ...this.repository.tripIds(eventIds, tour).flatMap((id): ResultCost[] => {
        const trip = this.trips.get(id)
        if (!trip) return []
        return [
          {
            kind: 'trip',
            id,
            label: [trip.travellerName, trip.destination].filter(Boolean).join(', '),
            date: trip.startAt.slice(0, 10),
            // A receipt in a currency without a rate makes the sum too low
            cents: trip.unconvertedCurrencies.length > 0 ? null : trip.totalCents
          }
        ]
      }),
      ...this.repository.receipts(eventIds, tour).map(
        ({ receipt, supplierCompanyName }): ResultCost => ({
          kind: 'receipt',
          id: receipt.id,
          label: supplierCompanyName || receipt.supplier_name || receipt.file_name,
          date: receipt.receipt_date,
          cents: receipt.currency === 'EUR' ? receipt.amount_cents : null
        })
      )
    ]
    const result = showResult(
      shows.map((show) => {
        const contract = contracts.get(show.bandId)
        return {
          status: show.status,
          feeCents: this.fee(show),
          agencyPercent: contract?.agencyPercent ?? 0,
          commissionPercent: contract?.commissionPercent ?? 0
        }
      }),
      costs
    )
    return { ...result, costs }
  }

  /** The settled fee in euros, else the guarantee */
  private fee(show: { guaranteeCents: number | null; settlement: string | null }): number | null {
    if (show.settlement === null) return show.guaranteeCents
    const input = SettlementInputSchema.safeParse(JSON.parse(show.settlement))
    if (!input.success) return show.guaranteeCents
    return gageInEuroCents(computeSettlement(input.data).gageCents, input.data)
  }

  targets(): CostTargetsDto {
    const events = this.repository.events()
    return { events, tours: this.repository.tours() }
  }
}
