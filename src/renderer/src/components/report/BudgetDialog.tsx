import { useState } from 'react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { parseAmount } from '@/lib/invoiceLabels'
import { amountText } from '@/components/receipts/receiptForm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { toCents } from '../../../../main/einvoice/amounts'
import { EXPENSE_KIND_LABELS, ExpenseKind } from '../../../../main/api/schemas/receipt.schema'
import type { ExpenseBudgets } from '../../../../main/api/schemas/finance.schema'
import { t } from '../../../../main/i18n/translate'

/** A monthly limit per expense kind; an empty field has none */
export function BudgetDialog({ onClose }: { onClose: () => void }) {
  const utils = trpcReact.useUtils()
  const budgets = trpcReact.report.budgets.useQuery(undefined, { staleTime: 0 })
  // Only what was typed; the rest shows what is stored
  const [typed, setTyped] = useState<Partial<Record<ExpenseKind, string>>>({})
  const save = trpcReact.report.setBudgets.useMutation({
    onSuccess: () => {
      void utils.report.invalidate()
      toast.success(t('Budgets gespeichert'))
      onClose()
    },
    onError: (e) => toast.error(t('Budgets nicht gespeichert'), { description: e.message })
  })
  const textOf = (kind: ExpenseKind): string =>
    typed[kind] ?? amountText(budgets.data?.[kind] ?? null)

  const submit = () => {
    const next: ExpenseBudgets = {}
    for (const kind of ExpenseKind.options) {
      const text = textOf(kind).trim()
      if (!text) continue
      const amount = parseAmount(text)
      if (amount === null || amount < 0) {
        toast.error(t('{{kind}}: Das ist kein Betrag', { kind: EXPENSE_KIND_LABELS[kind] }))
        return
      }
      if (toCents(amount) > 0) next[kind] = toCents(amount)
    }
    save.mutate(next)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>{t('Budgets')}</DialogTitle>
          <DialogDescription>
            {t(
              'Wie viel darf es im Monat höchstens sein? Für ein Quartal oder Jahr wird der Betrag hochgerechnet. Leer: kein Budget.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-6 flex-1 space-y-2 overflow-y-auto px-6 py-1">
          {ExpenseKind.options.map((kind) => (
            <div key={kind} className="flex items-center justify-between gap-4">
              <Label htmlFor={`budget-${kind}`}>{EXPENSE_KIND_LABELS[kind]}</Label>
              <div className="flex items-center gap-2">
                <Input
                  id={`budget-${kind}`}
                  className="w-32 text-right"
                  inputMode="decimal"
                  disabled={!budgets.data}
                  value={textOf(kind)}
                  onChange={(e) => setTyped({ ...typed, [kind]: e.target.value })}
                />
                <span className="text-sm text-muted-foreground">€</span>
              </div>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button onClick={submit} disabled={!budgets.data || save.isLoading}>
            {t('Speichern')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
