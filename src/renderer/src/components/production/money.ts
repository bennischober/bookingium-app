import { uiLocale } from '../../../../main/i18n/translate'

/** An amount in euro as the UI language writes it */
export const eur = (value: number): string =>
  value.toLocaleString(uiLocale(), { style: 'currency', currency: 'EUR' })

/** A typed amount ("1.234,50" or "1234.5"), null when empty or not a number */
export function parseAmount(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const normalized = trimmed.includes(',') ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed
  const value = Number(normalized)
  return Number.isFinite(value) && value >= 0 ? value : null
}
