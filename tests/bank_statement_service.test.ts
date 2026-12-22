// Bank statements stored and assigned: re-import, partial payments, invoice status, receipts
import 'reflect-metadata'
import { describe, it, expect } from 'vitest'
import { container } from 'tsyringe'
import { eq } from 'drizzle-orm'
import { CompanyService } from '../src/main/services/CompanyService'
import { BankStatementService } from '../src/main/services/BankStatementService'
import { db } from '../src/main/db/index'
import { schema } from '../src/main/db/schema'
import { setupTestDb } from './helpers/setup'
import { InvoiceRepository } from '../src/main/repositories/InvoiceRepository'
import { InvoiceMapper } from '../src/main/api/mappers/invoice.mapper'
import { PDFDocument, StandardFonts } from 'pdf-lib'

setupTestDb()

const csv = (lines: string[]): Uint8Array =>
  new TextEncoder().encode(
    [
      'Buchungstag;Name Zahlungsbeteiligter;IBAN Zahlungsbeteiligter;Verwendungszweck;Betrag',
      ...lines
    ].join('\r\n')
  )

async function issuedInvoice(number: number, grossCents: number) {
  const company = await container
    .resolve(CompanyService)
    .createCompany({ name: 'Beispiel Agentur GmbH' })
  const snapshot = db
    .insert(schema.invoice_party_snapshot)
    .values({ kind: 'band', legal_name: 'Muster Band GbR', iban: 'DE89370400440532013000' })
    .returning({ id: schema.invoice_party_snapshot.id })
    .get()
  return db
    .insert(schema.invoice)
    .values({
      company_id: company.id,
      recipient_snapshot_id: snapshot.id,
      invoice_number: number,
      status: 'issued',
      total_gross_cents: grossCents
    })
    .returning({ id: schema.invoice.id })
    .get().id
}

const statusOf = (id: number) =>
  db
    .select({ status: schema.invoice.status })
    .from(schema.invoice)
    .where(eq(schema.invoice.id, id))
    .get()!.status

describe('bank statement service', () => {
  const service = container.resolve(BankStatementService)

  it('stores a statement once, asks for columns it does not know', async () => {
    const file = csv([
      '01.12.2026;Muster Band GbR;;RE 7001;100,00',
      '02.12.2026;Beispiel Bank;;Gebühr;-5,00'
    ])
    expect(await service.import(file, 'umsatz.csv')).toEqual({
      kind: 'imported',
      added: 2,
      skipped: 0,
      linked: 0,
      ignored: 0
    })
    expect(await service.import(file, 'umsatz.csv')).toEqual({
      kind: 'imported',
      added: 0,
      skipped: 2,
      linked: 0,
      ignored: 0
    })
    const odd = new TextEncoder().encode('A;B\r\n1;2\r\n')
    expect(await service.import(odd, 'x.csv')).toEqual({ kind: 'mapping', headers: ['A', 'B'] })
    // Picked columns that hold no date: nothing to import
    await expect(
      service.import(odd, 'x.csv', {
        date: 0,
        amount: 1,
        name: -1,
        iban: -1,
        purpose: -1,
        currency: -1
      })
    ).rejects.toThrow('keine Buchungen')
  })

  it('marks an invoice paid after two partial payments and opens it again when one is taken back', async () => {
    const invoiceId = await issuedInvoice(2026101, 119000)
    await service.import(
      csv([
        '03.12.2026;Muster Band GbR;DE89370400440532013000;Anzahlung RE 2026101;500,00',
        '10.12.2026;Muster Band GbR;DE89370400440532013000;Rest 2026101;690,00'
      ]),
      'teil.csv'
    )
    const open = service.list({ filter: 'open', page: 1, pageSize: 50, search: '2026101' })
    expect(open.items).toHaveLength(2)
    expect(
      open.items.every((item) => item.suggestions[0]?.id === invoiceId && item.suggestions[0].sure)
    ).toBe(true)

    expect(await service.acceptSure()).toBeGreaterThanOrEqual(2)
    expect(statusOf(invoiceId)).toBe('paid')
    const history = db
      .select()
      .from(schema.invoice_status_change)
      .where(eq(schema.invoice_status_change.invoice_id, invoiceId))
      .all()
    expect(history.map((row) => row.status)).toContain('paid')

    const done = service.list({ filter: 'all', page: 1, pageSize: 50, search: '2026101' })
    const allocation = done.items[0].allocations[0]
    await service.removeAllocation(allocation.id)
    expect(statusOf(invoiceId)).toBe('issued')
  })

  it('refuses money out for an invoice and more than the booking holds', async () => {
    const invoiceId = await issuedInvoice(2026102, 1000)
    await service.import(csv(['04.12.2026;Beispiel Hotel;;Zimmer;-40,00']), 'out.csv')
    const out = service.list({ filter: 'open', page: 1, pageSize: 50, search: 'Zimmer' }).items[0]
    await expect(
      service.allocate({ transactionId: out.row.id, target: { kind: 'invoice', id: invoiceId } })
    ).rejects.toThrow('Abbuchung')

    const receipt = db
      .insert(schema.receipt)
      .values({
        amount_cents: 4000,
        supplier_name: 'Beispiel Hotel',
        file_name: 'h.pdf',
        file_path: 'r/h.pdf',
        file_size: 1
      })
      .returning({ id: schema.receipt.id })
      .get()
    await expect(
      service.allocate({
        transactionId: out.row.id,
        target: { kind: 'receipt', id: receipt.id },
        amountCents: 5000
      })
    ).rejects.toThrow('höher')
    await service.allocate({
      transactionId: out.row.id,
      target: { kind: 'receipt', id: receipt.id }
    })
    expect(
      service.list({ filter: 'open', page: 1, pageSize: 50, search: 'Zimmer' }).items
    ).toHaveLength(0)
  })

  it('leaves ignored bookings out of the open list', async () => {
    await service.import(csv(['05.12.2026;Beispiel Versicherung;;Beitrag;-12,00']), 'ign.csv')
    const row = service.list({ filter: 'open', page: 1, pageSize: 50, search: 'Versicherung' })
      .items[0]
    service.setIgnored(row.row.id, true)
    expect(
      service.list({ filter: 'open', page: 1, pageSize: 50, search: 'Versicherung' }).items
    ).toHaveLength(0)
  })

  it('lists an invoice with what is paid and whether it went to DATEV', async () => {
    const invoiceId = await issuedInvoice(2026103, 20000)
    const companyId = db
      .select({ id: schema.invoice.company_id })
      .from(schema.invoice)
      .where(eq(schema.invoice.id, invoiceId))
      .get()!.id
    const listed = async () =>
      (await container.resolve(InvoiceRepository).listByCompany(companyId))
        .map((entity) => InvoiceMapper.toListItemDto(entity))
        .find((invoice) => invoice.id === invoiceId)!
    expect(await listed()).toMatchObject({ paidAmount: 0, datev: 'none' })

    await service.import(csv(['06.12.2026;Muster Band GbR;;RE 2026103;50,00']), 'part.csv')
    const row = service.list({ filter: 'open', page: 1, pageSize: 50, search: '2026103' }).items[0]
    await service.allocate({
      transactionId: row.row.id,
      target: { kind: 'invoice', id: invoiceId }
    })
    const transfer = {
      invoice_id: invoiceId,
      to: 'upload@duo.example.test',
      file_name: 'RE-2026103.pdf',
      mail_account_id: 'a',
      send_key: 'k-2026103'
    }
    db.insert(schema.datev_transfer).values(transfer).run()
    expect(await listed()).toMatchObject({ paidAmount: 50, status: 'issued', datev: 'pending' })
    db.update(schema.datev_transfer)
      .set({ status: 'sent', sent_at: '2026-12-06 10:00:00' })
      .where(eq(schema.datev_transfer.send_key, 'k-2026103'))
      .run()
    expect((await listed()).datev).toBe('sent')
  })

  it('reads a DATEV PDF: links a paid invoice, keeps an open one, hides the rest', async () => {
    const paidId = await issuedInvoice(2026105, 30000)
    db.update(schema.invoice).set({ status: 'paid' }).where(eq(schema.invoice.id, paidId)).run()
    const openId = await issuedInvoice(2026106, 45000)
    // A page as DATEV lays it out (A4 landscape): [x, y from the top, text]
    const pieces: [number, number, string][] = [
      [20, 31, 'Beispiel Sparkasse BLZ: 37040044 - Konto-Nr.: 532013000'],
      [63, 120, '10.12.2026'],
      [123, 120, '10.12.2026'],
      [183, 120, 'Muster Band GbR'],
      [303, 120, 'COBADEFFXXX'],
      [303, 130, 'DE89370400440532013000'],
      [423, 120, 'SVWZ+Rechnung 2026105'],
      [626, 120, '300,00'],
      [768, 120, '1'],
      [63, 150, '11.12.2026'],
      [123, 150, '11.12.2026'],
      [183, 150, 'Muster Band GbR'],
      [303, 150, 'DE89370400440532013000'],
      [423, 150, 'SVWZ+RE 2026106'],
      [626, 150, '450,00'],
      [63, 180, '12.12.2026'],
      [123, 180, '12.12.2026'],
      [183, 180, 'Beispiel Versicherung'],
      [303, 180, 'DE02120300000000202051'],
      [423, 180, 'Beitrag Dezember'],
      [423, 190, '2026'],
      [630, 180, '-1.274,21'],
      [20, 564, '18.12.2026'],
      [740, 564, 'Seite 1 von 1']
    ]
    const pdf = await PDFDocument.create()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    const page = pdf.addPage([842, 595])
    for (const [x, y, text] of pieces) page.drawText(text, { x, y: 595 - y, size: 8, font })
    const result = await service.import(await pdf.save(), 'Kontoumsaetze.pdf')
    expect(result).toEqual({ kind: 'imported', added: 3, skipped: 0, linked: 1, ignored: 1 })

    const all = service.list({ filter: 'all', page: 1, pageSize: 50, search: 'Muster Band' }).items
    const paid = all.find((item) => item.row.purpose.includes('2026105'))!
    expect(paid.allocations[0]).toMatchObject({ invoiceId: paidId, amountCents: 30000 })
    expect(paid.row.account_iban).toBe('DE89370400440532013000')
    const open = service.list({ filter: 'open', page: 1, pageSize: 50, search: '2026106' }).items
    expect(open[0].suggestions[0]).toMatchObject({ id: openId, sure: true })
    const hidden = service.list({ filter: 'all', page: 1, pageSize: 50, search: 'Versicherung' })
    expect(hidden.items[0].row).toMatchObject({
      ignored: true,
      amount_cents: -127421,
      purpose: 'Beitrag Dezember 2026'
    })

    // A receipt filed later: the hidden booking is assigned to it on the next look
    const receipt = db
      .insert(schema.receipt)
      .values({
        amount_cents: -127421,
        supplier_name: 'Beispiel Versicherung',
        file_name: 'v.pdf',
        file_path: 'r/v.pdf',
        file_size: 1
      })
      .returning({ id: schema.receipt.id })
      .get()
    await service.recheckHidden()
    const shown = service.list({ filter: 'all', page: 1, pageSize: 50, search: 'Versicherung' })
    expect(shown.items[0].row.ignored).toBe(false)
    expect(shown.items[0].allocations[0]).toMatchObject({
      receiptId: receipt.id,
      amountCents: 127421
    })
  })

  it('uses a booking up only once, whatever other bookings pay', async () => {
    const first = await issuedInvoice(5001, 10000)
    const second = await issuedInvoice(5002, 10000)
    await service.import(
      csv(['05.12.2026;Einmal GmbH;;RE 5001;100,00', '06.12.2026;Frei GmbH;;ohne Nummer;777,00']),
      'einmal.csv'
    )
    const row = (search: string) =>
      service.list({ filter: 'all', page: 1, pageSize: 50, search }).items[0]
    const used = row('Einmal').row
    await service.allocate({ transactionId: used.id, target: { kind: 'invoice', id: first } })
    expect(row('Einmal').row.assignedCents).toBe(10000)
    expect(row('Frei').row.assignedCents).toBe(0)
    await expect(
      service.allocate({ transactionId: used.id, target: { kind: 'invoice', id: second } })
    ).rejects.toThrow()
    expect(statusOf(second)).toBe('issued')
  })

  it('never pays an invoice in another currency', async () => {
    const id = await issuedInvoice(5003, 10000)
    db.update(schema.invoice).set({ currency: 'GBP' }).where(eq(schema.invoice.id, id)).run()
    await service.import(csv(['07.12.2026;Pfund Ltd;;RE 5003;100,00']), 'pfund.csv')
    const [item] = service.list({
      filter: 'open',
      page: 1,
      pageSize: 50,
      search: 'Pfund Ltd'
    }).items
    expect(item.suggestions.map((s) => s.id)).not.toContain(id)
    await expect(
      service.allocate({ transactionId: item.row.id, target: { kind: 'invoice', id } })
    ).rejects.toThrow(/GBP/)
    expect(statusOf(id)).toBe('issued')
  })

  it('stores a booking once from CSV and CAMT, and two equal transfers twice', async () => {
    const entry = (ref: string) => `<Ntry><Amt Ccy="EUR">42.00</Amt><CdtDbtInd>CRDT</CdtDbtInd>
      <Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>2026-12-08</Dt></BookgDt><AcctSvcrRef>${ref}</AcctSvcrRef>
      <NtryDtls><TxDtls><RltdPties><Dbtr><Pty><Nm>Doppel GmbH</Nm></Pty></Dbtr></RltdPties>
      <RmtInf><Ustrd>Doppelt gemoppelt</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>`
    const camt = new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>
      <Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><Stmt>
      <Acct><Id><IBAN>DE02120300000000202051</IBAN></Id></Acct>${entry('D1')}${entry('D2')}
      </Stmt></BkToCstmrStmt></Document>`)
    await service.import(csv(['08.12.2026;Doppel GmbH;;Doppelt gemoppelt;42,00']), 'bank.csv')
    // One of the two equal transfers is the stored one
    expect(await service.import(camt, 'bank.xml')).toMatchObject({ added: 1, skipped: 1 })
    expect(await service.import(camt, 'bank.xml')).toMatchObject({ added: 0, skipped: 2 })
  })
})
