import { useRef, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ExternalLink, Landmark, Pencil, Trash2, Upload } from 'lucide-react'
import {
  LIST_CHUNK_SIZE,
  infiniteListOptions,
  listRows,
  listTotal,
  useListSearch,
  useListSorting
} from '@/hooks/useListQuery'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { confirmAction } from '@/lib/confirm'
import { formatShortDate } from '@/lib/utils'
import { formatMoney } from '@/lib/invoiceLabels'
import { DataTable } from '@/components/data-table'
import { ListPageHeader, ListToolbar } from '@/components/ListPageHeader'
import { MonthFilter } from '@/components/MonthFilter'
import { RowActionButton, RowActions } from '@/components/row-action-button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { droppedFilePaths } from '@/components/documents/documentFiles'
import { ReceiptDialog } from '@/components/receipts/ReceiptDialog'
import { ExpenseKindSelect } from '@/components/receipts/ExpenseKindSelect'
import { PaymentBadge } from '@/components/PaymentBadge'
import { DatevStateBadge } from '@/components/DatevStateBadge'
import { fromCents } from '../../../main/einvoice/amounts'
import {
  EXPENSE_KIND_LABELS,
  ExpenseKind,
  RECEIPT_CATEGORIES,
  RECEIPT_CATEGORY_LABELS,
  type ReceiptCategory,
  type ReceiptDto,
  type ReceiptSource
} from '../../../main/api/schemas/receipt.schema'
import { t } from '../../../main/i18n/translate'

const ALL = 'all'
const NO_KIND = 'none'

/** #225: received documents (Belege) and their hand-over to DATEV */
export default function ReceiptPage() {
  const utils = trpcReact.useUtils()
  const { sorting, setSorting, sortInput } = useListSorting('receipts', {
    id: 'receiptDate',
    desc: true
  })
  const [search, setSearch] = useListSearch('receipts')
  const [category, setCategory] = useState<ReceiptCategory | typeof ALL>(ALL)
  const [kind, setKind] = useState<ExpenseKind | typeof ALL | typeof NO_KIND>(ALL)
  const [notSent, setNotSent] = useState(false)
  const [month, setMonth] = useState('')
  // Dropped or picked files, taken one after another
  const [queue, setQueue] = useState<ReceiptSource[]>([])
  const [queueIndex, setQueueIndex] = useState(0)
  const [editing, setEditing] = useState<ReceiptDto | null>(null)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  const receipts = trpcReact.receipt.list.useInfiniteQuery(
    {
      pageSize: LIST_CHUNK_SIZE,
      search: search || undefined,
      category: category === ALL ? undefined : category,
      expenseKind: kind === ALL ? undefined : kind === NO_KIND ? '' : kind,
      notSent: notSent || undefined,
      month: month || undefined,
      ...sortInput
    },
    infiniteListOptions
  )

  const failed = (title: string) => (error: { message: string }) =>
    toast.error(title, { description: error.message })
  const remove = trpcReact.receipt.delete.useMutation({
    onSuccess: () => {
      void utils.receipt.invalidate()
      toast.success(t('Beleg gelöscht'), { description: t('Die Datei liegt im Papierkorb.') })
    },
    onError: failed(t('Beleg konnte nicht gelöscht werden'))
  })
  const saveKind = trpcReact.receipt.setExpenseKind.useMutation({
    onSuccess: () => void utils.receipt.invalidate(),
    onError: failed(t('Beleg konnte nicht gespeichert werden'))
  })
  const open = trpcReact.receipt.open.useMutation({
    onError: failed(t('Datei konnte nicht geöffnet werden'))
  })
  const send = trpcReact.receipt.sendToDatev.useMutation({
    onSuccess: (result) => {
      void utils.receipt.invalidate()
      if (result.success) toast.success(t('An DATEV übergeben'), { description: result.to })
      else toast.error(t('Nicht an DATEV übergeben'), { description: result.error })
    },
    onError: failed(t('Nicht an DATEV übergeben'))
  })

  const startQueue = (sources: ReceiptSource[]) => {
    if (sources.length === 0) return
    setQueue(sources)
    setQueueIndex(0)
  }
  const nextInQueue = () => {
    if (queueIndex + 1 < queue.length) setQueueIndex(queueIndex + 1)
    else setQueue([])
  }

  const pickFiles = async () => {
    const paths = await window.api.pickReceiptFiles()
    startQueue(paths.map((path) => ({ kind: 'file' as const, path })))
  }

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const paths = droppedFilePaths(e)
    if (paths.length === 0) {
      toast.error(t('Dateien konnten nicht gelesen werden'), {
        description: t(
          'Diese Drag-Quelle stellt keine lokalen Dateien bereit. Bitte „Belege hinzufügen“ verwenden.'
        )
      })
      return
    }
    startQueue(paths.map((path) => ({ kind: 'file' as const, path })))
  }

  const sendToDatev = async (receipt: ReceiptDto) => {
    if (receipt.datev !== 'none') {
      const again = await confirmAction({
        title: t('Noch einmal an DATEV übergeben?'),
        description:
          receipt.datev === 'sent'
            ? t(
                'Der Beleg ist schon übergeben. Ein zweites Mal wird er in DATEV ein zweiter Beleg.'
              )
            : receipt.datev === 'external'
              ? t(
                  'Der Beleg ist als „schon direkt in DATEV hochgeladen“ markiert. Ein zweites Mal wird er dort ein zweiter Beleg.'
                )
              : t(
                  'Die erste Übergabe wartet noch auf die Bestätigung des Servers. Ein zweites Mal kann in DATEV ein doppelter Beleg werden.'
                ),
        confirmLabel: t('Trotzdem übergeben')
      })
      if (!again) return
    }
    send.mutate({ id: receipt.id })
  }

  const confirmRemove = async (receipt: ReceiptDto) => {
    const confirmed = await confirmAction({
      title: t('Beleg „{{fileName}}“ löschen?', { fileName: receipt.fileName }),
      description:
        receipt.datev === 'sent'
          ? t('Die Datei kommt in den Papierkorb. In DATEV bleibt der übergebene Beleg.')
          : t('Die Datei kommt in den Papierkorb.'),
      confirmLabel: t('Löschen'),
      destructive: true
    })
    if (confirmed) remove.mutate({ id: receipt.id })
  }

  const columns: ColumnDef<ReceiptDto>[] = [
    {
      id: 'receiptDate',
      accessorKey: 'receiptDate',
      header: t('Datum'),
      cell: ({ row }) =>
        row.original.receiptDate ? formatShortDate(row.original.receiptDate) : '–'
    },
    {
      id: 'supplierName',
      accessorKey: 'supplierName',
      header: t('Lieferant'),
      cell: ({ row }) => row.original.supplierName || '–'
    },
    {
      id: 'category',
      accessorKey: 'category',
      header: t('Belegart'),
      cell: ({ row }) => RECEIPT_CATEGORY_LABELS[row.original.category]
    },
    {
      id: 'expenseKind',
      header: t('Wofür'),
      enableSorting: false,
      cell: ({ row }) => (
        // The row's own click opens the receipt
        <div onClick={(e) => e.stopPropagation()}>
          <ExpenseKindSelect
            className="h-8 w-44"
            value={row.original.expenseKind}
            onChange={(expenseKind) => saveKind.mutate({ id: row.original.id, expenseKind })}
          />
        </div>
      )
    },
    {
      id: 'amountCents',
      accessorKey: 'amountCents',
      header: t('Betrag'),
      cell: ({ row }) =>
        row.original.amountCents === null ? (
          '–'
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {formatMoney(fromCents(row.original.amountCents), row.original.currency)}
            <PaymentBadge
              paidCents={row.original.paidCents}
              totalCents={row.original.amountCents}
              currency={row.original.currency}
            />
          </span>
        )
    },
    { id: 'fileName', accessorKey: 'fileName', header: t('Datei') },
    {
      id: 'datev',
      header: 'DATEV',
      enableSorting: false,
      cell: ({ row }) => (
        <DatevStateBadge
          state={row.original.datev}
          notYet={
            row.original.tripId !== null && !row.original.tripReport
              ? t('mit der Reise')
              : t('offen')
          }
        />
      )
    },
    {
      id: 'actions',
      header: t('Aktionen'),
      cell: ({ row }) => (
        <RowActions>
          <RowActionButton
            icon={ExternalLink}
            label={t('Öffnen')}
            onClick={() => open.mutate({ id: row.original.id })}
          />
          <RowActionButton
            icon={Landmark}
            label={t('An DATEV übergeben')}
            onClick={() => void sendToDatev(row.original)}
          />
          <RowActionButton
            icon={Pencil}
            label={t('Bearbeiten')}
            onClick={() => setEditing(row.original)}
          />
          <RowActionButton
            icon={Trash2}
            label={t('Löschen')}
            destructive
            onClick={() => void confirmRemove(row.original)}
          />
        </RowActions>
      )
    }
  ]

  return (
    <div
      className="relative flex h-full min-h-0 w-full flex-col p-6"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        dragDepth.current++
        setDragging(true)
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={(e) => {
        e.preventDefault()
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDragging(false)
      }}
      onDrop={onDrop}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-4 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-background/85">
          <div className="text-center">
            <Upload className="mx-auto mb-2 h-8 w-8 text-primary" />
            <p className="font-medium">{t('Belege hier ablegen')}</p>
            <p className="text-sm text-muted-foreground">
              {t('PDF, E-Rechnung (XML), JPG, PNG oder HEIC')}
            </p>
          </div>
        </div>
      )}

      <ListPageHeader
        title={t('Belege')}
        description={t(
          'Eingangsrechnungen, Kreditkarten- und Kassenbelege für DATEV. Dateien hierher ziehen oder hinzufügen.'
        )}
      >
        <Select value={category} onValueChange={(value) => setCategory(value as typeof category)}>
          <SelectTrigger className="w-52" aria-label={t('Belegart')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('Alle Belegarten')}</SelectItem>
            {RECEIPT_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {RECEIPT_CATEGORY_LABELS[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={kind} onValueChange={(value) => setKind(value as typeof kind)}>
          <SelectTrigger className="w-48" aria-label={t('Wofür')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('Wofür: alle')}</SelectItem>
            <SelectItem value={NO_KIND}>{t('Nicht angegeben')}</SelectItem>
            {ExpenseKind.options.map((k) => (
              <SelectItem key={k} value={k}>
                {EXPENSE_KIND_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <MonthFilter value={month} onChange={setMonth} />
        <div className="flex items-center gap-2">
          <Switch id="receipts-not-sent" checked={notSent} onCheckedChange={setNotSent} />
          <Label htmlFor="receipts-not-sent">{t('Nur nicht übergebene')}</Label>
        </div>
      </ListPageHeader>

      <DataTable
        columns={columns}
        data={listRows(receipts.data)}
        itemLabel={{ singular: t('Beleg'), plural: t('Belege') }}
        hasMore={receipts.hasNextPage ?? false}
        isLoadingMore={receipts.isFetchingNextPage}
        onLoadMore={() => void receipts.fetchNextPage()}
        sorting={sorting}
        onSortingChange={setSorting}
        filtered={Boolean(search) || category !== ALL || kind !== ALL || notSent || Boolean(month)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('Belege filtern…')}
        onRowClick={(receipt) => setEditing(receipt)}
        isLoading={receipts.isLoading}
        error={receipts.error}
        onRetry={() => void receipts.refetch()}
        total={listTotal(receipts.data)}
        actionButton={
          <ListToolbar createLabel={t('+ Belege hinzufügen')} onCreate={() => void pickFiles()} />
        }
      />

      {queue.length > 0 && (
        <ReceiptDialog
          open
          onOpenChange={(next) => {
            if (!next) nextInQueue()
          }}
          source={queue[queueIndex]}
          position={{ index: queueIndex, count: queue.length }}
        />
      )}
      {editing && (
        <ReceiptDialog
          open
          onOpenChange={(next) => {
            if (!next) setEditing(null)
          }}
          receipt={editing}
        />
      )}
    </div>
  )
}
