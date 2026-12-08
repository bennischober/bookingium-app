import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Eye, Landmark, Pencil, Printer, Trash2 } from 'lucide-react'
import { toast } from '@/lib/toast'
import { trpcReact } from '@/lib/trpc'
import { RowActionButton, RowActions } from '@/components/row-action-button'
import { invoiceNumberLabel } from '@/lib/invoiceLabels'
import {
  isInvoiceLocked,
  type InvoiceListItemDto
} from '../../../../main/api/schemas/invoice.schema'
import { confirmAction } from '@/lib/confirm'
import { useStaffAccess } from '@/hooks/useStaffAccess'
import { datevTransferLabel } from './datevTransfer'
import { DATEV_CATEGORY_LABELS } from '../../../../main/api/schemas/datev.schema'
import { t } from '../../../../main/i18n/translate'

/**
 * Open / print / delete buttons of an invoice row (invoice list and an
 * event's Finanzen tab). Drafts open in the caller's sheet; issued invoices
 * open on their page and can't be deleted - they are cancelled there.
 */
export function InvoiceRowActions({
  invoice,
  onOpen
}: {
  invoice: InvoiceListItemDto
  /** Opens a draft */
  onOpen: (invoiceId: number) => void
}) {
  const navigate = useNavigate()
  const utils = trpcReact.useUtils()
  const locked = isInvoiceLocked(invoice.status)
  const { locked: staffLocked } = useStaffAccess()
  const [handingOver, setHandingOver] = useState(false)

  // "An DATEV übergeben" without opening the print page: main renders it in a hidden window.
  // Rechnungsausgang; other categories stay on the print page.
  const handToDatev = async () => {
    const latest = (await utils.datev.listForInvoice.fetch(invoice.id))[0]
    if (
      latest &&
      !(await confirmAction({
        title: t('Erneut an DATEV übergeben?'),
        description: `${datevTransferLabel(latest)}. DATEV legt dann einen zweiten Beleg an.`,
        confirmLabel: t('Erneut übergeben')
      }))
    )
      return
    setHandingOver(true)
    try {
      const result = await window.api.sendInvoiceToDatevInBackground(invoice.id)
      if (!result.success) {
        toast.error(t('Übergabe an DATEV fehlgeschlagen'), {
          description: result.error,
          ...(result.setup
            ? {
                action: {
                  label: t('Einstellungen öffnen'),
                  onClick: () =>
                    void navigate({
                      to: '/settings',
                      search: { tab: result.setup === 'datev' ? 'invoices' : 'email' }
                    })
                }
              }
            : {})
        })
        return
      }
      const where = `${DATEV_CATEGORY_LABELS.outgoing} – ${result.to}`
      if (result.eInvoice?.state === 'incomplete')
        toast.warning(t('An DATEV übergeben'), {
          description: `${where}. PDF ohne E-Rechnung – es fehlt: ${result.eInvoice.missing.join('; ')}`
        })
      else toast.success(t('An DATEV übergeben'), { description: where })
    } finally {
      void utils.datev.invalidate()
      setHandingOver(false)
    }
  }

  const deleteMutation = trpcReact.invoice.delete.useMutation({
    onSuccess: () => {
      void utils.invoice.invalidate()
      void utils.dealMemo.getById.invalidate()
      void utils.dashboard.invalidate()
      toast.success(t('Entwurf gelöscht'))
    },
    onError: (error) =>
      toast.error(t('Rechnung konnte nicht gelöscht werden'), { description: error.message })
  })

  return (
    <RowActions>
      <RowActionButton
        icon={locked ? Eye : Pencil}
        label={locked ? t('Anzeigen') : t('Bearbeiten')}
        onClick={() =>
          locked
            ? navigate({ to: '/invoices/$invoiceId', params: { invoiceId: String(invoice.id) } })
            : onOpen(invoice.id)
        }
      />
      <RowActionButton
        icon={Printer}
        label={t('Drucken / Als PDF speichern')}
        onClick={() =>
          navigate({
            to: '/invoices/$invoiceId/print',
            params: { invoiceId: String(invoice.id) }
          })
        }
      />
      {!staffLocked && (
        <RowActionButton
          icon={Landmark}
          label={handingOver ? t('Wird übergeben…') : t('An DATEV übergeben')}
          disabled={invoice.status === 'draft' || handingOver}
          disabledReason={
            invoice.status === 'draft'
              ? t('Ein Entwurf geht nicht an DATEV – die Rechnung zuerst stellen')
              : undefined
          }
          onClick={() => void handToDatev()}
        />
      )}
      <RowActionButton
        icon={Trash2}
        label={t('Entwurf löschen')}
        destructive
        disabled={locked || deleteMutation.isPending}
        disabledReason={
          locked
            ? t('Gestellte Rechnungen können nicht gelöscht werden – bitte stornieren')
            : undefined
        }
        onClick={async () => {
          if (
            await confirmAction({
              title: t('{{invoiceNumberLabel}} löschen?', {
                invoiceNumberLabel: invoiceNumberLabel(invoice.invoiceNumber)
              }),
              description: t('Der Entwurf wird endgültig entfernt.'),
              confirmLabel: t('Löschen'),
              destructive: true
            })
          ) {
            deleteMutation.mutate(invoice.id)
          }
        }}
      />
    </RowActions>
  )
}
