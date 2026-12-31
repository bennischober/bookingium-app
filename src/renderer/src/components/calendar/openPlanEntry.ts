import type { useNavigate } from '@tanstack/react-router'
import type { CalendarPlanEntryDto } from '../../../../main/api/schemas/calendar_plan.schema'

/** Opens the show, release or band a calendar entry is about, where it is changed */
export function openPlanEntry(
  navigate: ReturnType<typeof useNavigate>,
  { key, target }: CalendarPlanEntryDto
): void {
  const id = String(target.id)
  if (target.type === 'release')
    void navigate({ to: '/releases/$releaseId', params: { releaseId: id } })
  else if (target.type === 'band')
    void navigate({ to: '/band/$bandId', params: { bandId: id }, search: { tab: 'marketing' } })
  else {
    const tab = key.startsWith('advancing')
      ? 'advancing'
      : key.startsWith('deposit')
        ? 'financials'
        : undefined
    void navigate({ to: '/events/$eventId', params: { eventId: id }, search: { tab } })
  }
}
