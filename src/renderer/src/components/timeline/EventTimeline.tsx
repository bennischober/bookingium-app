import { useNavigate } from '@tanstack/react-router'
import { trpcReact } from '@/lib/trpc'
import { localIsoDate } from '@/lib/followUps'
import { useEventSteps } from '@/hooks/useEventSteps'
import type { DealMemoDetailDto } from '../../../../main/api/schemas/deal_memo.schema'
import { Timeline } from './Timeline'
import { eventTimeline, followUpItems, marketingItems } from './timelineItems'

/** The show's dates: contract, deposits, advancing, hotel, invoice, marketing and follow-ups */
export function EventTimeline({ event }: { event: DealMemoDetailDto }) {
  const navigate = useNavigate()
  // The country decides whether the show needs papers; the event itself does not carry it
  const venue = trpcReact.venue.getById.useQuery(
    { id: event.venueId ?? 0 },
    { enabled: event.venueId !== null }
  )
  const settings = trpcReact.settings.get.useQuery()
  const advancing = trpcReact.advancing.get.useQuery({ eventId: event.id })
  const steps = useEventSteps(event.id)
  const openItems = trpcReact.dashboard.openItems.useQuery({ eventId: event.id })
  const papers = trpcReact.eventStep.tourPapers.useQuery(
    { tour: event.tour },
    { enabled: event.tour !== '' }
  )
  const marketing = trpcReact.marketing.actions.useQuery({ dealMemoId: event.id })
  const followUps = trpcReact.followUp.listOpenByRecord.useQuery({ type: 'event', id: event.id })
  // The act of an own event has the promoter's list there; and no half-loaded, jumping picture
  if (
    event.productionId !== null ||
    !settings.data ||
    !advancing.data ||
    !openItems.data ||
    steps.isLoading
  )
    return null

  const items = eventTimeline({
    event,
    country: venue.data?.address?.countryCode ?? '',
    hotelDays: settings.data.openItemsHotelDays,
    advancingDone: advancing.data.status === 'done',
    ticked: new Set(steps.done.keys()),
    tourPapersDone:
      (papers.data ?? []).length > 0 && (papers.data ?? []).every((paper) => paper.doneAt !== null),
    invoiceOpen: openItems.data.some((item) => item.kind === 'invoice'),
    today: localIsoDate()
  })
  if (items.length === 0) return null

  return (
    <Timeline
      items={[
        ...items,
        ...marketingItems(marketing.data ?? []),
        ...followUpItems(followUps.data ?? [])
      ]}
      record={{ type: 'event', id: event.id, name: event.name }}
      onOpenTab={(tab) => navigate({ to: '.', search: { tab } as never, replace: true })}
      // Nothing but the show's day is no plan
      min={2}
    />
  )
}
