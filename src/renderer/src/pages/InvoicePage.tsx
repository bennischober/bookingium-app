import { ExportButton } from '@/components/export/ExportButton'
import {
  LIST_CHUNK_SIZE,
  infiniteListOptions,
  listRows,
  listTotal,
  useListSorting,
  useListSearch
} from '@/hooks/useListQuery'
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { formatShortDate } from '@/lib/utils'
import type { ColumnDef } from '@tanstack/react-table'
import { Mail } from 'lucide-react'
import { toast } from '@/lib/toast'
import { trpcReact } from '@/lib/trpc'
import { DataTable } from '@/components/data-table'
import { FormSheet } from '@/components/form-sheet'
import { useFormSheet } from '@/hooks/useFormSheet'
import { PaymentBadge } from '@/components/PaymentBadge'
import { DatevStateBadge } from '@/components/DatevStateBadge'
import { toCents } from '../../../main/einvoice/amounts'
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge'
import { InvoiceForm } from '@/components/forms/InvoiceForm'
import { InvoiceEditSheet } from '@/components/invoice/InvoiceEditSheet'
import { InvoiceRowActions } from '@/components/invoice/InvoiceRowActions'
import {
  emailedLabel,
  formatMoney,
  invoiceFollowUpName,
  invoiceNumberLabel
} from '@/lib/invoiceLabels'
import { useFollowUpNudge } from '@/hooks/useFollowUpNudge'
import {
  isInvoiceLocked,
  type InvoiceDto,
  type InvoiceListItemDto
} from '../../../main/api/schemas/invoice.schema'
import { useListSearchActions } from '@/hooks/useListSearchActions'
import { ListPageHeader, ListToolbar } from '@/components/ListPageHeader'
import { MonthFilter } from '@/components/MonthFilter'
import { Tip } from '@/components/Tip'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { t } from '../../../main/i18n/translate'

const ALL_DUE = 'all'
type DueFilter = 'open' | 'overdue' | typeof ALL_DUE
const isDueFilter = (value: string): value is DueFilter =>
  value === 'open' || value === 'overdue' || value === ALL_DUE

/** A name on one line, cut off with its full text as tooltip, so the amount stays in view */
function OneLine({ text }: { text: string | null | undefined }) {
  return (
    <span className="block max-w-44 truncate" title={text ?? undefined}>
      {text || '-'}
    </span>
  )
}

export default function InvoicePage() {
  const { sorting, setSorting, sortInput } = useListSorting('invoices', {
    id: 'issueDate',
    desc: true
  })
  const [search, setSearch] = useListSearch('invoices')
  const [month, setMonth] = useState('')
  // ?filter=open|overdue from the dashboard's tiles
  const [due, setDue] = useState<DueFilter>(ALL_DUE)

  // Create uses the form sheet; existing invoices open in the edit sheet
  // (drafts editable, issued invoices locked)
  const sheet = useFormSheet<InvoiceDto>()
  const [openInvoiceId, setOpenInvoiceId] = useState<number | null>(null)
  const utils = trpcReact.useUtils()

  // ?create=true / ?open=<id> from the search palette and the "+ Neu" menu
  useListSearchActions({
    onCreate: () => sheet.openCreate(),
    onOpen: (id) => setOpenInvoiceId(id),
    onFilter: (filter) => isDueFilter(filter) && setDue(filter)
  })

  const invoices = trpcReact.invoice.getAllPaginated.useInfiniteQuery(
    {
      pageSize: LIST_CHUNK_SIZE,
      search: search || undefined,
      month: month || undefined,
      due: due === ALL_DUE ? undefined : due,
      ...sortInput
    },
    infiniteListOptions
  )

  // Like the row's first action: drafts open in the edit sheet, the others on their page
  const navigate = useNavigate()
  const openInvoice = (invoice: InvoiceListItemDto) =>
    isInvoiceLocked(invoice.status)
      ? void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: String(invoice.id) } })
      : setOpenInvoiceId(invoice.id)

  const nudgeFollowUp = useFollowUpNudge()
  const createMutation = trpcReact.invoice.create.useMutation({
    onSuccess: (created) => {
      utils.invoice.invalidate()
      utils.dealMemo.getById.invalidate()
      utils.dashboard.invalidate()
      sheet.close()
      if (created.status === 'draft') {
        void nudgeFollowUp(t('Entwurf angelegt'), {
          record: { type: 'invoice', id: created.id, name: invoiceFollowUpName(created) },
          note: t('Entwurf vervollständigen')
        })
      } else {
        toast.success(
          t('Rechnung {{invoiceNumberLabel}} gestellt', {
            invoiceNumberLabel: invoiceNumberLabel(created.invoiceNumber)
          })
        )
      }
    },
    onError: (error) =>
      toast.error(t('Rechnung konnte nicht erstellt werden'), { description: error.message })
  })

  const rows = useMemo(() => listRows(invoices.data), [invoices.data])

  const columns: ColumnDef<InvoiceListItemDto>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: t('Rechnungsnr.'),
      cell: ({ row }) => invoiceNumberLabel(row.original.invoiceNumber)
    },
    {
      accessorKey: 'issueDate',
      header: t('Datum'),
      cell: ({ row }) => formatShortDate(row.original.issueDate)
    },
    {
      accessorKey: 'recipientName',
      header: t('Rechnungsempfänger'),
      cell: ({ row }) => <OneLine text={row.original.recipientName} />
    },
    {
      accessorKey: 'dealMemoName',
      header: t('Event'),
      cell: ({ row }) => <OneLine text={row.original.dealMemoName} />
    },
    {
      accessorKey: 'totalAmount',
      header: t('Betrag'),
      cell: ({ row }) => formatMoney(row.original.totalAmount, row.original.currency)
    },
    {
      accessorKey: 'status',
      header: t('Status'),
      cell: ({ row }) => {
        const invoice = row.original
        const emailed = emailedLabel(invoice)
        return (
          <span className="inline-flex items-center gap-1.5">
            <InvoiceStatusBadge
              status={invoice.status}
              kind={invoice.kind}
              cancelsInvoiceNumber={invoice.cancelsInvoiceNumber}
            />
            {invoice.status !== 'paid' && (
              <PaymentBadge
                paidCents={toCents(invoice.paidAmount)}
                totalCents={toCents(invoice.totalGrossAmount)}
                currency={invoice.currency}
              />
            )}
            {emailed && (
              <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-label={emailed} role="img">
                <title>{emailed}</title>
              </Mail>
            )}
          </span>
        )
      }
    },
    {
      id: 'datev',
      header: 'DATEV',
      enableSorting: false,
      // A draft is not handed over yet
      cell: ({ row }) =>
        row.original.status === 'draft' ? (
          <span className="text-muted-foreground">–</span>
        ) : (
          <DatevStateBadge state={row.original.datev} />
        )
    },
    {
      accessorKey: 'companyName',
      header: t('Rechnungssteller'),
      cell: ({ row }) => <OneLine text={row.original.companyName} />
    },
    {
      accessorKey: 'periodLabel',
      header: t('Zeitraum'),
      cell: ({ row }) => row.original.periodLabel || '-'
    },
    {
      id: 'actions',
      header: t('Aktionen'),
      cell: ({ row }) => <InvoiceRowActions invoice={row.original} onOpen={setOpenInvoiceId} />
    }
  ]

  return (
    <div className="flex h-full min-h-0 w-full flex-col p-6">
      <ListPageHeader
        title={t('Rechnungen')}
        description={t(
          'Eventbezogene oder eigenständige Rechnungen mit bearbeitbarem Status und Positionen erstellen.'
        )}
      >
        <Select value={due} onValueChange={(value) => setDue(value as DueFilter)}>
          <SelectTrigger className="w-40" aria-label={t('Zahlungsstand')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_DUE}>{t('Alle Rechnungen')}</SelectItem>
            <SelectItem value="open">{t('Offen')}</SelectItem>
            <SelectItem value="overdue">{t('Überfällig')}</SelectItem>
          </SelectContent>
        </Select>
        <MonthFilter value={month} onChange={setMonth} />
      </ListPageHeader>
      <Tip id="invoices" className="mb-4" />

      <DataTable
        columns={columns}
        data={rows}
        itemLabel={{ singular: t('Rechnung'), plural: t('Rechnungen') }}
        hasMore={invoices.hasNextPage ?? false}
        isLoadingMore={invoices.isFetchingNextPage}
        onLoadMore={() => void invoices.fetchNextPage()}
        sorting={sorting}
        onSortingChange={setSorting}
        filtered={Boolean(search) || Boolean(month) || due !== ALL_DUE}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('Rechnungen filtern…')}
        isLoading={invoices.isLoading}
        error={invoices.error}
        onRetry={() => void invoices.refetch()}
        total={listTotal(invoices.data)}
        onRowClick={openInvoice}
        actionButton={
          <ListToolbar createLabel={t('+ Neue Rechnung')} onCreate={sheet.openCreate}>
            <ExportButton list="invoices" sort={sortInput} search={search} month={month} />
          </ListToolbar>
        }
      />

      <FormSheet
        isOpen={sheet.isOpen}
        onClose={sheet.close}
        mode="create"
        title={t('Neue Rechnung anlegen')}
        description={t('Rechnung mit Positionen erstellen – als Entwurf oder direkt gestellt.')}
      >
        <InvoiceForm
          key={sheet.isOpen ? 'create-open' : 'create'}
          mode="create"
          onCancel={sheet.close}
          onCreate={(payload) => createMutation.mutate(payload)}
          onUpdate={() => {}}
          isSubmitting={createMutation.isPending}
        />
      </FormSheet>

      <InvoiceEditSheet invoiceId={openInvoiceId} onClose={() => setOpenInvoiceId(null)} />
    </div>
  )
}
