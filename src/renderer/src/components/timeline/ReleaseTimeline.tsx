import { useNavigate } from '@tanstack/react-router'
import { trpcReact } from '@/lib/trpc'
import { releaseTitle } from '@/components/release/releaseText'
import type { ReleaseDetailDto } from '../../../../main/api/schemas/release.schema'
import { Timeline } from './Timeline'
import { followUpItems, marketingItems, releaseTimeline } from './timelineItems'

/** The release's dates: pre-orders, release day, its marketing measures and follow-ups */
export function ReleaseTimeline({ release }: { release: ReleaseDetailDto }) {
  const navigate = useNavigate()
  const marketing = trpcReact.marketing.actions.useQuery({ releaseId: release.id })
  const followUps = trpcReact.followUp.listOpenByRecord.useQuery({
    type: 'release',
    id: release.id
  })
  return (
    <Timeline
      items={[
        ...releaseTimeline(release),
        ...marketingItems(marketing.data ?? [], 'marketing'),
        ...followUpItems(followUps.data ?? [])
      ]}
      record={{ type: 'release', id: release.id, name: releaseTitle(release) }}
      onOpenTab={(tab) => navigate({ to: '.', search: { tab } as never, replace: true })}
    />
  )
}
