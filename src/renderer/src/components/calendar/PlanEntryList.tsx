import { useNavigate } from '@tanstack/react-router'
import type { CalendarPlanEntryDto } from '../../../../main/api/schemas/calendar_plan.schema'
import { t } from '../../../../main/i18n/translate'
import { openPlanEntry } from './openPlanEntry'

/** A day's deadlines and its release and marketing dates; a click opens where each is changed */
export function PlanEntryList({ entries }: { entries: CalendarPlanEntryDto[] }) {
  const navigate = useNavigate()
  return (
    <ul className="space-y-1.5" aria-label={t('Fristen, Releases und Marketing')}>
      {entries.map((entry) => (
        <li key={entry.key} className="text-sm">
          <button
            type="button"
            className="text-left hover:underline"
            onClick={() => openPlanEntry(navigate, entry)}
          >
            <span className="font-medium">{entry.title}</span>
            <span className="text-muted-foreground"> · {entry.detail}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
