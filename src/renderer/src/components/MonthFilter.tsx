import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { t } from '../../../main/i18n/translate'

/** A list's month filter ("YYYY-MM", '' = all months); the field's own clear button resets it */
export function MonthFilter({
  value,
  onChange
}: {
  value: string
  onChange: (month: string) => void
}) {
  return (
    <div className="relative">
      <Input
        type="month"
        // Empty, the browser shows only dashes: hidden behind "Alle Monate" until typed into
        className={cn('peer w-44', !value && 'not-focus:text-transparent')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={t('Monat')}
        title={t('Nur diesen Monat zeigen')}
      />
      {!value && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm peer-focus:hidden"
        >
          {t('Alle Monate')}
        </span>
      )}
    </div>
  )
}
