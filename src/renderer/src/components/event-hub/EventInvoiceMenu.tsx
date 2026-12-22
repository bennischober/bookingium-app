import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { formatMoney } from '@/lib/invoiceLabels'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { DealMemoDetailDto } from '../../../../main/api/schemas/deal_memo.schema'
import type { EventInvoiceOfferDto } from '../../../../main/api/schemas/invoice.schema'
import { t } from '../../../../main/i18n/translate'

function offerLabel(offer: EventInvoiceOfferDto): string {
  if (offer.source === 'deposit') return t('{{position}}. Vorkasse', { position: offer.position })
  return offer.source === 'settlement' ? t('Laut Abrechnung') : t('Gage')
}

/**
 * "+ Rechnung erstellen" of an event: a draft over what is still to be billed (prepayments, the
 * rest of the fee or the settlement), or an empty one. Opens the draft right away.
 */
export function EventInvoiceMenu({
  event,
  onCreated
}: {
  event: DealMemoDetailDto
  onCreated: (invoiceId: number) => void
}) {
  const utils = trpcReact.useUtils()
  const [open, setOpen] = useState(false)
  // staleTime 0: fee, prepayments, settlement and invoices all change the offers
  const offers = trpcReact.invoice.eventOffers.useQuery(event.id, { staleTime: 0 })
  const callbacks = {
    onSuccess: (created: { id: number }) => {
      void utils.invoice.invalidate()
      void utils.dealMemo.getById.invalidate(event.id)
      void utils.dashboard.invalidate()
      onCreated(created.id)
      toast.success(t('Entwurf für dieses Event angelegt'))
    },
    onError: (error: { message: string }) =>
      toast.error(t('Rechnung konnte nicht erstellt werden'), { description: error.message })
  }
  const createEmpty = trpcReact.invoice.createForDealMemo.useMutation(callbacks)
  const createFromEvent = trpcReact.invoice.createFromEvent.useMutation(callbacks)
  const pending = createEmpty.isPending || createFromEvent.isPending

  const empty = () =>
    createEmpty.mutate({
      dealMemoId: event.id,
      companyId: event.invoiceCompanyId,
      status: 'draft',
      currency: 'EUR',
      totalAmount: 0,
      notes: ''
    })

  if (!offers.data?.length) {
    return (
      <Button size="sm" onClick={empty} disabled={pending || offers.isLoading}>
        {t('+ Rechnung erstellen')}
      </Button>
    )
  }

  const item =
    'flex w-full items-center justify-between gap-4 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" disabled={pending}>
          {t('+ Rechnung erstellen')}
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-1">
        <div role="menu" className="flex flex-col">
          {offers.data.map((offer) => (
            <button
              key={`${offer.source}-${offer.depositId}`}
              type="button"
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false)
                createFromEvent.mutate({
                  eventId: event.id,
                  source: offer.source,
                  depositId: offer.depositId
                })
              }}
            >
              <span>{offerLabel(offer)}</span>
              <span className="text-muted-foreground tabular-nums">
                {t('{{amount}} netto', { amount: formatMoney(offer.netAmount, offer.currency) })}
              </span>
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            className={`${item} border-t`}
            onClick={() => {
              setOpen(false)
              empty()
            }}
          >
            {t('Leerer Entwurf')}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
