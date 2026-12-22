import { z } from 'zod'
import { ReceiptCategory, ReceiptDatevState } from './receipt.schema'

// #225 step 2: business trips (Reisekostenabrechnung). Amounts are integer cents.

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export const TripMealsInput = z.object({
  breakfast: z.boolean(),
  lunch: z.boolean(),
  dinner: z.boolean()
})

const COUNTRY = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Ländercode mit 2 Buchstaben (z. B. DE)')

/** A day spent in another country than the trip's, with that country's two rates */
export const TripDayRateInput = z.object({
  countryCode: COUNTRY,
  partialCents: z.number().int().min(0),
  fullCents: z.number().int().min(0)
})

export const TripVehicle = z.enum(['car', 'other'])
export type TripVehicle = z.infer<typeof TripVehicle>

export const TripFields = z.object({
  /** null: the default company */
  companyId: z.number().int().positive().nullable(),
  personId: z.number().int().positive().nullable(),
  travellerName: z.string().trim().min(1, 'Bitte die reisende Person angeben').max(200),
  purpose: z.string().trim().max(500).default(''),
  destination: z.string().trim().max(200).default(''),
  /** Where the trip started (Reiseweg von) */
  origin: z.string().trim().max(200).default(''),
  countryCode: COUNTRY.default('DE'),
  startAt: z.string().regex(DATE_TIME, 'Beginn mit Datum und Uhrzeit'),
  endAt: z.string().regex(DATE_TIME, 'Ende mit Datum und Uhrzeit'),
  overnight: z.boolean().default(true),
  /** Per diem rates abroad; null = the domestic ones */
  ratePartialCents: z.number().int().min(0).nullable(),
  rateFullCents: z.number().int().min(0).nullable(),
  kilometres: z.number().int().min(0).max(100_000).default(0),
  vehicle: TripVehicle.default('car'),
  meals: z.record(z.string().regex(ISO_DATE), TripMealsInput).default({}),
  /** Days in another country than the trip's (a trip to Zürich with days in Germany) */
  dayRates: z.record(z.string().regex(ISO_DATE), TripDayRateInput).default({}),
  /** Euros per unit of a receipt currency ("CHF": 1.07); receipts without a rate are not added */
  exchangeRates: z
    .record(z.string().regex(/^[A-Z]{3}$/), z.number().positive().max(100_000))
    .default({}),
  /** Advance paid before the trip (Vorschuss), deducted from the payout */
  advanceCents: z.number().int().min(0).default(0),
  category: ReceiptCategory.default('other'),
  notes: z.string().trim().max(2000).default(''),
  /** What it is a cost of (Ergebnis): one show, or a whole tour by its name */
  dealMemoId: z.number().int().positive().nullable().default(null),
  tour: z.string().trim().default('')
})
export type TripFields = z.infer<typeof TripFields>

export const UpdateTripInput = TripFields.extend({ id: z.number().int().positive() })
export type UpdateTripInput = z.infer<typeof UpdateTripInput>

export const TripReceiptDto = z.object({
  id: z.number(),
  receiptDate: z.string().nullable(),
  supplierName: z.string(),
  fileName: z.string(),
  amountCents: z.number().nullable(),
  currency: z.string()
})
export type TripReceiptDto = z.infer<typeof TripReceiptDto>

export const TripDto = TripFields.extend({
  id: z.number(),
  companyName: z.string(),
  receipts: z.array(TripReceiptDto),
  allowancesCents: z.number(),
  mileageCents: z.number(),
  /** Receipts in euros */
  receiptsCents: z.number(),
  totalCents: z.number(),
  /** totalCents less the advance; negative when the traveller pays back */
  payoutCents: z.number(),
  /** Currencies of receipts without an exchange rate: listed, not added */
  unconvertedCurrencies: z.array(z.string()),
  /** The generated report, stored as a receipt; null before the first one */
  report: z
    .object({
      receiptId: z.number(),
      fileName: z.string(),
      datev: ReceiptDatevState,
      createdAt: z.string()
    })
    .nullable(),
  updatedAt: z.string()
})
export type TripDto = z.infer<typeof TripDto>
