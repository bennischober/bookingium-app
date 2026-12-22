import { AlertTriangle } from 'lucide-react'
import { usePaymentBehaviour } from '@/hooks/usePaymentBehaviour'

/** The payment behaviour of a company as a line, nothing without any invoice */
export function PaymentBehaviour({ companyId }: { companyId: number | null }) {
  const behaviour = usePaymentBehaviour(companyId)
  if (!behaviour) return null
  return (
    <p
      className={`flex items-center gap-1.5 text-sm ${
        behaviour.late ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'
      }`}
    >
      {behaviour.late && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      {behaviour.text}
    </p>
  )
}
