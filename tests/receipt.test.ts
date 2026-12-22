// #225: receipts (Belege) - reading a file, storing it (photos as PDF), naming it, the list with
// its filters, and the DATEV bookkeeping for receipts next to invoices.
import 'reflect-metadata'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { container } from 'tsyringe'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { embedFacturX } from '../src/main/einvoice/facturx'
import { ReceiptService, UNSUPPORTED_RECEIPT_FILE } from '../src/main/services/ReceiptService'
import { CompanyService } from '../src/main/services/CompanyService'
import { DatevService } from '../src/main/services/DatevService'
import { ReceiptMapper } from '../src/main/api/mappers/receipt.mapper'
import { decode as decodeJpeg, encode as encodeJpeg } from 'jpeg-js'
import {
  photoForPdf,
  receiptFileKind,
  receiptFileName,
  shrink,
  suggestReceiptName
} from '../src/main/receipts/receiptFiles'
import { receiptDatevMail, sendDatevMail, type DatevSendLedger } from '../src/main/mail/datevSend'
import { setStorageBasePath } from '../src/main/utils/fileStorage'
import type { ReceiptFields } from '../src/main/api/schemas/receipt.schema'
import { setupTestDb } from './helpers/setup'
import { CII_INVOICE } from './helpers/receivedEInvoices'

setupTestDb()

let storage: string
beforeAll(() => {
  storage = join(mkdtempSync(join(tmpdir(), 'bookingum-receipts-')), 'storage')
  setStorageBasePath(storage)
})
afterAll(() => {
  setStorageBasePath(null)
  rmSync(join(storage, '..'), { recursive: true, force: true })
})

// A 1×1 PNG
const PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  )
)

// A 64×48 red HEIC, as an iPhone writes them (made with pillow-heif)
const HEIC = Uint8Array.from(
  Buffer.from(
    'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAX1tZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABoQABAAAAAAAAAB0AAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAA/WlwcnAAAADdaXBjbwAAAHZodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQAqQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq5Ka5uAhoMCAAAAMDIAAAAwAhYgABAAZEAcFzwIkAAAATY29scm5jbHgAAQANAAaAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAoY2xhcAAAAEAAAAABAAAAMAAAAAEAAAAAAAAAAv////AAAAACAAAAEHBpeGkAAAAAAwgICAAAABhpcG1hAAAAAAAAAAEAAQWBAgMFhAAAACVtZGF0AAAAGSgBrxOA9SeBP//gpUf/utZ4fg8Lfnny1PA=',
    'base64'
  )
)

/** A noisy photo-sized JPEG, so it is large like one from a phone */
function bigJpeg(width: number, height: number): Uint8Array {
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < data.length; i++) data[i] = (i * 2654435761) >>> 24
  return new Uint8Array(encodeJpeg({ width, height, data }, 95).data)
}

async function plainPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.addPage()
  return doc.save()
}

/** A PDF whose page holds these lines as text, like an invoice from a word processor */
async function textPdf(lines: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const page = doc.addPage()
  lines.forEach((line, i) => page.drawText(line, { x: 50, y: 780 - i * 16, size: 11, font }))
  return doc.save()
}

const fields = (overrides: Partial<ReceiptFields> = {}): ReceiptFields => ({
  companyId: null,
  category: 'incoming',
  receiptDate: '2026-11-03',
  amountCents: 1190,
  currency: 'EUR',
  supplierCompanyId: null,
  supplierName: 'Hotel Beispiel',
  reference: 'H-17',
  notes: '',
  fileName: 'Hotel',
  inDatev: false,
  ...overrides
})

describe('receipt files', () => {
  it('tells the kind by the first bytes', async () => {
    expect(receiptFileKind(await plainPdf())).toBe('pdf')
    expect(receiptFileKind(PNG)).toBe('png')
    expect(receiptFileKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg')
    expect(receiptFileKind(new TextEncoder().encode('\uFEFF  <x/>'))).toBe('xml')
    expect(receiptFileKind(new TextEncoder().encode('Hallo'))).toBeNull()
    expect(receiptFileKind(HEIC)).toBe('heic')
  })

  it('turns an iPhone HEIC into a JPEG', async () => {
    const photo = await photoForPdf(HEIC, 'heic')
    expect(photo.kind).toBe('jpeg')
    const image = decodeJpeg(photo.bytes, { useTArray: true })
    expect([image.width, image.height]).toEqual([64, 48])
    // still red after decoding and re-encoding
    expect(image.data[0]).toBeGreaterThan(150)
    expect(image.data[1]).toBeLessThan(80)
  })

  it('shrinks a large phone photo to a readable size and leaves small ones alone', async () => {
    const large = bigJpeg(4032, 1000)
    expect(large.length).toBeGreaterThan(1_000_000)
    const photo = await photoForPdf(large, 'jpeg')
    expect(photo.bytes.length).toBeLessThan(large.length / 4)
    const image = decodeJpeg(photo.bytes, { useTArray: true })
    expect([image.width, image.height]).toEqual([1344, 333])

    const small = new Uint8Array(
      encodeJpeg({ width: 8, height: 8, data: new Uint8Array(256) }).data
    )
    expect((await photoForPdf(small, 'jpeg')).bytes).toBe(small)
    expect((await photoForPdf(PNG, 'png')).bytes).toBe(PNG)
    // a JPEG jpeg-js cannot read is kept, not lost
    const broken = new Uint8Array(1_100_000)
    broken.set([0xff, 0xd8, 0xff])
    expect((await photoForPdf(broken, 'jpeg')).bytes).toBe(broken)
  })

  it('averages pixel blocks when shrinking', () => {
    const data = new Uint8Array(4000 * 2 * 4).fill(0)
    for (let i = 0; i < data.length; i += 8) data[i] = 200 // every other pixel red 200
    const small = shrink({ width: 4000, height: 2, data })
    expect([small.width, small.height]).toEqual([2000, 1])
    expect(small.data[0]).toBe(100)
  })

  it('makes names safe and keeps the stored extension', () => {
    expect(receiptFileName('Hotel: März/Zimmer?', 'pdf')).toBe('Hotel März Zimmer.pdf')
    expect(receiptFileName('foto.jpg', 'pdf')).toBe('foto.pdf')
    expect(receiptFileName('IMG_0042.HEIC', 'pdf')).toBe('IMG_0042.pdf')
    expect(receiptFileName('  ', 'xml')).toBe('Beleg.xml')
    expect(
      suggestReceiptName({
        receiptDate: '2026-11-03',
        supplierName: 'Hotel Beispiel',
        reference: 'H-17',
        categoryLabel: 'Kreditkartenbelege'
      })
    ).toBe('2026-11-03 Hotel Beispiel H-17 Kreditkartenbelege')
  })
})

describe('receipts', () => {
  const receipts = container.resolve(ReceiptService)
  const companies = container.resolve(CompanyService)
  const datev = container.resolve(DatevService)
  let ownId: number

  beforeAll(async () => {
    const own = await companies.createCompany({
      name: 'Agentur Beispiel',
      isDefaultForInvoicing: true
    })
    ownId = own.id
  })

  it('reads an e-invoice PDF: date, amount, number and supplier come from the XML', async () => {
    const pdf = await embedFacturX(await plainPdf(), CII_INVOICE, { title: 'Rechnung' })
    const draft = await receipts.read(pdf, 'Rechnung.pdf')
    expect(draft.isEInvoice).toBe(true)
    expect(draft.fields).toMatchObject({
      category: 'incoming',
      receiptDate: '2026-11-03',
      amountCents: 119000,
      currency: 'EUR',
      supplierName: 'Bühnentechnik Beispiel GmbH & Co. KG',
      reference: 'RE-2026-0042',
      fileName: '2026-11-03 Bühnentechnik Beispiel GmbH & Co. KG RE-2026-0042 Rechnungseingang'
    })
    expect(draft.supplierMatch).toBeNull()
  })

  it('reads a plain PDF or a photo with only the file name filled', async () => {
    const draft = await receipts.read(PNG, 'Tankbeleg.png')
    expect(draft).toMatchObject({ isEInvoice: false, isImage: true })
    expect(draft.fields).toMatchObject({
      fileName: 'Tankbeleg',
      amountCents: null,
      receiptDate: null
    })
    await expect(receipts.read(new TextEncoder().encode('Hallo'), 'x.txt')).rejects.toThrow(
      UNSUPPORTED_RECEIPT_FILE
    )
    await expect(receipts.read(new TextEncoder().encode('<a/>'), 'x.xml')).rejects.toThrow(
      'keine E-Rechnung'
    )
  })

  // The first PDF here loads pdfjs, which alone takes 10 s and more on the Windows CI runner
  it('guesses the fields of a plain PDF from its text, skipping the own company', async () => {
    const pdf = await textPdf([
      'Hotel Beispiel GmbH · Musterstraße 1 · 12345 Musterstadt',
      'Agentur Beispiel GmbH',
      'Rechnungsnummer: H-2026-17',
      'Rechnungsdatum: 03.11.2026',
      'Übernachtung 2 89,00 € 178,00 €',
      'Gesamtbetrag inkl. 7 % MwSt. 178,00 €'
    ])
    const draft = await receipts.read(pdf, 'scan0001.pdf')
    expect(draft).toMatchObject({ isEInvoice: false, readFromText: true, supplierMatch: null })
    expect(draft.fields).toMatchObject({
      receiptDate: '2026-11-03',
      amountCents: 17800,
      currency: 'EUR',
      supplierName: 'Hotel Beispiel GmbH',
      supplierCompanyId: null,
      reference: 'H-2026-17',
      fileName: '2026-11-03 Hotel Beispiel GmbH H-2026-17 Rechnungseingang'
    })
  }, 60_000)

  it('links a known supplier by the USt-IdNr. in a plain PDF', async () => {
    const supplier = await companies.createCompany({
      name: 'Tontechnik Beispiel GmbH',
      vatId: 'DE 987 654 321'
    })
    const pdf = await textPdf(['Rechnung 2026-55', 'Summe 59,50 EUR', 'USt-IdNr. DE987654321'])
    const draft = await receipts.read(pdf, 'rechnung.pdf')
    expect(draft.supplierMatch).toEqual({ id: supplier.id, name: 'Tontechnik Beispiel GmbH' })
    expect(draft.supplierVatId).toBe('DE987654321')
    expect(draft.fields).toMatchObject({
      supplierCompanyId: supplier.id,
      supplierName: 'Tontechnik Beispiel GmbH',
      amountCents: 5950
    })
  })

  it('keeps only the file name for a PDF without text (a scan)', async () => {
    const draft = await receipts.read(await plainPdf(), 'Scan.pdf')
    expect(draft.readFromText).toBe(false)
    expect(draft.fields).toMatchObject({ fileName: 'Scan', amountCents: null, receiptDate: null })
  })

  it('stores a photo as a one-page PDF under the default company', async () => {
    const id = await receipts.create(fields({ fileName: 'Tankbeleg.png' }), PNG, null)
    const row = receipts.getById(id)!
    expect(row.receipt.company_id).toBe(ownId)
    expect(row.receipt.file_name).toBe('Tankbeleg.pdf')
    expect(row.receipt.file_path.replace(/\\/g, '/')).toBe('receipts/2026-11/Tankbeleg.pdf')
    const stored = readFileSync(join(storage, row.receipt.file_path))
    const doc = await PDFDocument.load(stored)
    expect(doc.getPageCount()).toBe(1)
    expect(ReceiptMapper.toDto(row)).toMatchObject({
      companyName: 'Agentur Beispiel',
      supplierName: 'Hotel Beispiel',
      datev: 'none',
      fromMail: false
    })
  })

  it('stores an iPhone HEIC as a one-page PDF', async () => {
    expect((await receipts.read(HEIC, 'IMG_0042.HEIC')).isImage).toBe(true)
    const id = await receipts.create(
      fields({ fileName: 'Handyfoto', supplierName: 'Bäckerei Beispiel', reference: '' }),
      HEIC,
      null
    )
    const row = receipts.getById(id)!
    expect(row.receipt.file_name).toBe('Handyfoto.pdf')
    const doc = await PDFDocument.load(readFileSync(join(storage, row.receipt.file_path)))
    expect(doc.getPageCount()).toBe(1)
  })

  it('keeps another own company when one is picked, and renames without touching the file', async () => {
    const other = await companies.createCompany({ name: 'Zweite Firma' })
    const id = await receipts.create(
      fields({ companyId: other.id, fileName: 'Zug', category: 'credit_card' }),
      await plainPdf(),
      { messageId: '<m1@example.test>', mailAccountId: 'acc-1' }
    )
    const before = receipts.getById(id)!.receipt
    expect(before.company_id).toBe(other.id)
    expect(before.source_mail_account_id).toBe('acc-1')

    receipts.update({
      id,
      ...fields({ companyId: null, category: 'credit_card' }),
      fileName: 'Bahn Berlin'
    })
    const after = receipts.getById(id)!.receipt
    expect(after.file_name).toBe('Bahn Berlin.pdf')
    expect(after.file_path).toBe(before.file_path)
    // "Default" in the form keeps the stored company
    expect(after.company_id).toBe(other.id)
    expect(existsSync(join(storage, after.file_path))).toBe(true)
  })

  it('lists with search and filters, newest receipt date first', async () => {
    await receipts.create(
      fields({ receiptDate: '2026-10-01', fileName: 'Alt', supplierName: 'Taxi' }),
      await plainPdf(),
      null
    )
    const all = receipts.list({ page: 1, pageSize: 50 })
    expect(all.items.map((r) => r.receipt.receipt_date)).toEqual(
      [...all.items.map((r) => r.receipt.receipt_date)].sort().reverse()
    )
    expect(
      receipts.list({ page: 1, pageSize: 50, search: 'taxi' }).items.map((r) => r.receipt.file_name)
    ).toEqual(['Alt.pdf'])
    expect(receipts.list({ page: 1, pageSize: 50, category: 'credit_card' }).total).toBe(1)
    expect(
      receipts
        .list({ page: 1, pageSize: 50, month: '2026-10' })
        .items.map((r) => r.receipt.file_name)
    ).toEqual(['Alt.pdf'])
  })

  it('lists receipts of companies with a DATEV address for their category until handed over', async () => {
    const id = await receipts.create(fields({ fileName: 'Offen' }), await plainPdf(), null)
    const pending = () => receipts.listNotHandedOver().map((row) => row.receipt.id)
    expect(pending()).toEqual([])

    // An address for another category does not count
    await datev.setUploadEmail({
      companyId: ownId,
      category: 'cash',
      datevUploadEmail: 'kasse@duo.example.test'
    })
    expect(pending()).toEqual([])
    await datev.setUploadEmail({
      companyId: ownId,
      category: 'incoming',
      datevUploadEmail: 'eingang@duo.example.test'
    })
    expect(pending()).toContain(id)

    datev.addPending({
      receiptId: id,
      category: 'incoming',
      to: 'eingang@duo.example.test',
      fileName: 'Offen.pdf',
      mailAccountId: 'acc-1',
      sendKey: 'receipt-key-1'
    })
    expect(pending()).not.toContain(id)
    expect(ReceiptMapper.toDto(receipts.getById(id)!).datev).toBe('pending')
    datev.confirm('receipt-key-1', 'acc-1', '<receipt-key-1@example.test>')
    expect(ReceiptMapper.toDto(receipts.getById(id)!).datev).toBe('sent')
    expect(
      receipts.list({ page: 1, pageSize: 50, notSent: true }).items.map((r) => r.receipt.id)
    ).not.toContain(id)
    expect(receipts.listTransfers(id)).toHaveLength(1)
  })

  it('leaves out a receipt uploaded to DATEV directly (#246)', async () => {
    const id = await receipts.create(fields({ fileName: 'Direkt' }), await plainPdf(), null)
    const pending = () => receipts.listNotHandedOver().map((row) => row.receipt.id)
    expect(pending()).toContain(id)
    receipts.update({ id, ...fields({ fileName: 'Direkt', inDatev: true }) })
    expect(pending()).not.toContain(id)
    expect(ReceiptMapper.toDto(receipts.getById(id)!).datev).toBe('external')
    expect(
      receipts.list({ page: 1, pageSize: 50, notSent: true }).items.map((r) => r.receipt.id)
    ).not.toContain(id)
  })
})

describe('the DATEV mail of a receipt', () => {
  const receipt = {
    categoryLabel: 'Kreditkartenbelege',
    receiptDate: '2026-11-03',
    amountCents: 12345,
    currency: 'EUR',
    supplierName: 'Hotel Beispiel',
    reference: 'H-17'
  }

  it('carries the one file and names category, supplier, date and amount', () => {
    const mail = receiptDatevMail({
      receipt,
      to: 'kk@duo.example.test',
      fileName: 'Hotel.pdf',
      contentType: 'application/pdf',
      bytes: new Uint8Array([37, 80, 68, 70]),
      sendKey: 'k'
    })
    expect(mail.subject).toBe('Kreditkartenbelege – Hotel Beispiel – H-17')
    expect(mail.bodyText).toContain('Belegdatum: 03.11.2026')
    expect(mail.bodyText).toContain('123,45')
    expect(mail.attachments).toHaveLength(1)
    expect(mail.attachments[0]).toMatchObject({
      filename: 'Hotel.pdf',
      contentType: 'application/pdf'
    })
  })

  it('records the receipt, not an invoice, and refuses a mail naming both or neither', async () => {
    const added: Parameters<DatevSendLedger['addPending']>[0][] = []
    const ledger: DatevSendLedger = {
      addPending: (input) => void added.push(input),
      dropPending: vi.fn(),
      hasPending: () => true,
      confirm: () => null
    }
    const mail = receiptDatevMail({
      receipt,
      to: 'kk@duo.example.test',
      fileName: 'Hotel.pdf',
      contentType: 'application/pdf',
      bytes: new Uint8Array([37, 80, 68, 70]),
      sendKey: 'k2'
    })
    const send = vi.fn(async () => ({ messageId: '<k2@example.test>' }))
    await sendDatevMail(
      { ledger, send },
      { receiptId: 5, category: 'credit_card', accountId: 'a', mail }
    )
    expect(added[0]).toMatchObject({ receiptId: 5, invoiceId: undefined, category: 'credit_card' })

    await expect(
      sendDatevMail({ ledger, send }, { category: 'credit_card', accountId: 'a', mail })
    ).rejects.toThrow('genau einen Beleg')
    await expect(
      sendDatevMail(
        { ledger, send },
        { invoiceId: 1, receiptId: 5, category: 'credit_card', accountId: 'a', mail }
      )
    ).rejects.toThrow('genau einen Beleg')
  })
})
