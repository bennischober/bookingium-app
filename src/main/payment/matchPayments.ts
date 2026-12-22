// ========================================
// Matching bank bookings to open invoices and receipts
// ========================================
// Money in is matched to issued invoices, money out to receipts. Pure; the service feeds it
// the open items and stores what the user confirms.
import { normalizeKey } from '../import/normalize'

export type MatchBooking = {
  amountCents: number
  counterpartyName: string
  counterpartyIban: string
  purpose: string
}

export type OpenItem = {
  kind: 'invoice' | 'receipt'
  id: number
  /** Invoice number, or the supplier's receipt number; '' for none */
  reference: string
  /** What is still to be paid, > 0 */
  openCents: number
  partyName: string
  partyIban: string
}

export type MatchCandidate = {
  kind: 'invoice' | 'receipt'
  id: number
  /** Number in the purpose (4), amount equals the open amount (3), IBAN (2), name (1) */
  score: number
  /** Safe to suggest on its own */
  sure: boolean
}

const STOP_WORDS = new Set([
  'gmbh',
  'mbh',
  'ug',
  'ag',
  'kg',
  'ohg',
  'gbr',
  'e',
  'v',
  'ev',
  'und',
  'the',
  'band',
  'ltd',
  'inc'
])

function nameWords(name: string): string[] {
  return normalizeKey(name)
    .split(' ')
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
}

function namesMatch(a: string, b: string): boolean {
  const words = new Set(nameWords(a))
  return nameWords(b).some((word) => words.has(word))
}

/** Every word of the shorter name is in the other ("Muster Band" and "Muster Band GbR") */
function sameName(a: string, b: string): boolean {
  const [short, long] = [nameWords(a), nameWords(b)].sort((x, y) => x.length - y.length)
  return short.length > 0 && short.every((word) => long.includes(word))
}

/** The reference as a whole token of the purpose ("RE 2026013," but not "120260131") */
function referenceIn(purpose: string, reference: string): boolean {
  const ref = reference.trim()
  // shortcut: a reference under 3 characters (invoice "7") is too common to count
  if (ref.length < 3) return false
  const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'iu').test(purpose)
}

/**
 * The open items a booking may pay, best first. One is `sure` when its number is in the
 * purpose and the money does not exceed what is open (a partial payment), or when the amount
 * is exactly what is open and the IBAN or the whole name fits - and no other item is as good.
 * One shared word ("Kulturverein") only makes a suggestion.
 */
export function matchBooking(booking: MatchBooking, items: OpenItem[]): MatchCandidate[] {
  const kind = booking.amountCents > 0 ? 'invoice' : 'receipt'
  const amount = Math.abs(booking.amountCents)
  const iban = booking.counterpartyIban.replace(/\s/g, '').toUpperCase()
  const candidates = items
    .filter((item) => item.kind === kind && item.openCents > 0)
    .map((item) => {
      const number = referenceIn(booking.purpose, item.reference)
      const exact = amount === item.openCents
      const ibanHit = iban !== '' && iban === item.partyIban.replace(/\s/g, '').toUpperCase()
      const nameHit = namesMatch(booking.counterpartyName, item.partyName)
      const score = (number ? 4 : 0) + (exact ? 3 : 0) + (ibanHit ? 2 : 0) + (nameHit ? 1 : 0)
      const strong =
        (number && amount <= item.openCents) ||
        (exact && (ibanHit || sameName(booking.counterpartyName, item.partyName)))
      return { kind: item.kind, id: item.id, score, strong }
    })
    .filter((candidate) => candidate.score >= 3)
    .sort((a, b) => b.score - a.score || a.id - b.id)
  const best = candidates[0]
  const unique = best !== undefined && candidates.filter((c) => c.score === best.score).length === 1
  return candidates.map(({ strong, ...candidate }, index) => ({
    ...candidate,
    sure: index === 0 && strong && unique
  }))
}

export type PaymentState = 'open' | 'partial' | 'paid'

/** How far an amount is paid; nothing to pay counts as open */
export function paymentState(paidCents: number, totalCents: number | null): PaymentState {
  if (paidCents <= 0 || totalCents === null || totalCents === 0) return 'open'
  return paidCents >= Math.abs(totalCents) ? 'paid' : 'partial'
}
