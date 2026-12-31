import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  EXPENSE_KIND_LABELS,
  ExpenseKind,
  type ReceiptDto
} from '../../../../main/api/schemas/receipt.schema'
import { t } from '../../../../main/i18n/translate'

// Radix does not allow '' as an item value
const NONE = 'none'

/** "Wofür": what the money was spent on */
export function ExpenseKindSelect({
  id,
  value,
  onChange,
  className
}: {
  id?: string
  value: ReceiptDto['expenseKind']
  onChange: (kind: ReceiptDto['expenseKind']) => void
  className?: string
}) {
  return (
    <Select
      value={value || NONE}
      onValueChange={(next) => onChange(next === NONE ? '' : (next as ExpenseKind))}
    >
      <SelectTrigger id={id} className={className} aria-label={t('Wofür')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{t('Nicht angegeben')}</SelectItem>
        {ExpenseKind.options.map((kind) => (
          <SelectItem key={kind} value={kind}>
            {EXPENSE_KIND_LABELS[kind]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
