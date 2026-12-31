import { inject, injectable } from 'tsyringe'
import { MarketingActionRepository } from '../repositories/MarketingActionRepository'
import { ReleaseRepository } from '../repositories/ReleaseRepository'
import { OpenItemsService } from './OpenItemsService'
import type { CalendarPlanEntryDto } from '../api/schemas/calendar_plan.schema'
import { t } from '../i18n/translate'

/** The calendar's deadlines of shows and its dates of releases and marketing measures */
@injectable()
export class CalendarPlanService {
  constructor(
    @inject(OpenItemsService) private openItems: OpenItemsService,
    @inject(ReleaseRepository) private releases: ReleaseRepository,
    @inject(MarketingActionRepository) private marketing: MarketingActionRepository
  ) {}

  between(from: string, to: string): CalendarPlanEntryDto[] {
    const within = (day: string | null): day is string => day !== null && day >= from && day <= to

    const deadlines = this.openItems.deadlinesBetween(from, to).map(
      (row): CalendarPlanEntryDto => ({
        key: `${row.kind}:${row.id}`,
        source: 'deadlines',
        date: row.date,
        title:
          row.kind === 'advancing'
            ? t('Advancing fertig')
            : row.kind === 'deposit'
              ? t('Vorkasse fällig')
              : t('Option läuft ab'),
        detail: row.eventName,
        bandId: row.bandId,
        tour: row.tour,
        target: { type: 'event', id: row.eventId }
      })
    )

    const releases = this.releases.datedBetween(from, to).flatMap((row) =>
      (
        [
          ['release', row.release_date, t('VÖ')],
          ['d2c', row.preorder_d2c_date, t('Pre-Order D2C')],
          ['retail', row.preorder_retail_date, t('Pre-Order Handel')],
          ['digital', row.preorder_digital_date, t('Pre-Order digital')]
        ] as const
      ).flatMap(([kind, date, title]): CalendarPlanEntryDto[] =>
        within(date)
          ? [
              {
                key: `release:${row.id}:${kind}`,
                source: 'planning',
                date,
                title,
                detail: row.title,
                bandId: row.band_id,
                tour: '',
                target: { type: 'release', id: row.id }
              }
            ]
          : []
      )
    )

    // A measure over several weeks shows where it starts and where it ends, not on every day
    const measures = this.marketing.datedBetween(from, to).flatMap((row) => {
      const oneDay = !row.start_date || !row.end_date || row.start_date === row.end_date
      const entry = (part: 'start' | 'end', date: string): CalendarPlanEntryDto => ({
        key: `marketing:${row.id}:${part}`,
        source: 'planning',
        date,
        title: oneDay
          ? row.title
          : part === 'start'
            ? t('Start: {{title}}', { title: row.title })
            : t('Ende: {{title}}', { title: row.title }),
        detail: row.bandName,
        bandId: row.band_id,
        tour: row.tour,
        target: { type: 'band', id: row.band_id }
      })
      return [
        ...(within(row.start_date) ? [entry('start', row.start_date)] : []),
        ...(within(row.end_date) && row.end_date !== row.start_date
          ? [entry('end', row.end_date)]
          : [])
      ]
    })

    return [...deadlines, ...releases, ...measures].sort((a, b) => a.date.localeCompare(b.date))
  }
}
