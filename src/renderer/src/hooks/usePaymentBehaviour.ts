import { trpcReact } from '@/lib/trpc'
import { t } from '../../../main/i18n/translate'

/** "Zahlt im Schnitt 18 Tage zu spät": how a company paid our invoices; null without any */
export function usePaymentBehaviour(companyId: number | null) {
  const { data } = trpcReact.company.paymentBehaviour.useQuery(companyId ?? 0, {
    enabled: companyId !== null
  })
  if (companyId === null || !data || (data.paid === 0 && data.overdue === 0)) return null
  const text = [
    data.paid > 0 &&
      (data.averageDaysLate > 0
        ? t('zahlt im Schnitt {{days}} Tage zu spät ({{late}} von {{count}} Rechnungen)', {
            days: data.averageDaysLate,
            late: data.late,
            count: data.paid
          })
        : t('zahlt pünktlich ({{count}} Rechnungen)', { count: data.paid })),
    data.overdue > 0 && t('{{count}} überfällig', { count: data.overdue })
  ]
    .filter(Boolean)
    .join(' · ')
  return { text, late: data.averageDaysLate > 0 || data.overdue > 0 }
}
