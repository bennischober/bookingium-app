// Bank statement import: CAMT.053 and CSV parsing, re-import keys, matching to open items
import { describe, it, expect } from 'vitest'
import {
  csvTable,
  detectCsvMapping,
  entryFingerprints,
  parseAmountCents,
  parseBankCsv,
  parseCamt
} from '../src/main/payment/bankStatement'
import { matchBooking, paymentState, type OpenItem } from '../src/main/payment/matchPayments'

// The IBAN as banks print it, in groups of four (built here: the groups look like a phone number)
const SPACED_IBAN = 'DE89370400440532013000'.replace(/(.{4})(?!$)/g, '$1 ')

const CAMT = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
 <BkToCstmrStmt>
  <Stmt>
   <Acct><Id><IBAN>DE02120300000000202051</IBAN></Id></Acct>
   <Ntry>
    <Amt Ccy="EUR">1190.00</Amt>
    <CdtDbtInd>CRDT</CdtDbtInd>
    <Sts><Cd>BOOK</Cd></Sts>
    <BookgDt><Dt>2026-12-01</Dt></BookgDt>
    <AcctSvcrRef>REF-1</AcctSvcrRef>
    <NtryDtls><TxDtls>
     <RltdPties>
      <Dbtr><Pty><Nm>Muster Band GbR</Nm></Pty></Dbtr>
      <DbtrAcct><Id><IBAN>DE89370400440532013000</IBAN></Id></DbtrAcct>
     </RltdPties>
     <RmtInf><Ustrd>Rechnung 2026013</Ustrd><Ustrd>Danke &amp; Gruß</Ustrd></RmtInf>
    </TxDtls></NtryDtls>
   </Ntry>
   <Ntry>
    <Amt Ccy="EUR">49.90</Amt>
    <CdtDbtInd>DBIT</CdtDbtInd>
    <Sts>BOOK</Sts>
    <BookgDt><DtTm>2026-12-02T10:00:00</DtTm></BookgDt>
    <NtryDtls>
     <TxDtls><Amt Ccy="EUR">40.00</Amt><RltdPties><Cdtr><Nm>Beispiel Hotel</Nm></Cdtr></RltdPties></TxDtls>
     <TxDtls><Amt Ccy="EUR">9.90</Amt><RltdPties><Cdtr><Nm>Beispiel Druck</Nm></Cdtr></RltdPties></TxDtls>
    </NtryDtls>
   </Ntry>
   <Ntry>
    <Amt Ccy="EUR">5.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>PDNG</Sts>
    <BookgDt><Dt>2026-12-03</Dt></BookgDt>
   </Ntry>
  </Stmt>
 </BkToCstmrStmt>
</Document>`

describe('parseCamt', () => {
  it('reads bookings, splits batches, skips pending ones', () => {
    const entries = parseCamt(CAMT)
    expect(entries).toHaveLength(3)
    expect(entries[0]).toEqual({
      bookingDate: '2026-12-01',
      amountCents: 119000,
      currency: 'EUR',
      counterpartyName: 'Muster Band GbR',
      counterpartyIban: 'DE89370400440532013000',
      purpose: 'Rechnung 2026013 Danke & Gruß',
      accountIban: 'DE02120300000000202051',
      bankReference: 'REF-1'
    })
    expect(entries.slice(1).map((e) => [e.bookingDate, e.amountCents, e.counterpartyName])).toEqual(
      [
        ['2026-12-02', -4000, 'Beispiel Hotel'],
        ['2026-12-02', -990, 'Beispiel Druck']
      ]
    )
  })

  it('refuses other XML', () => {
    expect(() => parseCamt('<Invoice/>')).toThrow('CAMT')
  })
})

describe('CSV', () => {
  const csv = [
    'Kontoinhaber;Muster Agentur',
    '',
    'Buchungstag;Valutadatum;Beguenstigter/Zahlungspflichtiger;Kontonummer/IBAN;Verwendungszweck;Betrag;Waehrung',
    `01.12.26;01.12.26;Muster Band GbR;${SPACED_IBAN};RE 2026013;1.190,00;EUR`,
    '02.12.2026;02.12.2026;Beispiel Hotel;;Zimmer;-40,00;EUR',
    ';;;;Summe;1.150,00;'
  ].join('\r\n')

  it('finds the header below the account details and maps the columns', () => {
    const { headers } = csvTable(csv)
    expect(detectCsvMapping(headers)).toEqual({
      date: 0,
      amount: 5,
      name: 2,
      iban: 3,
      purpose: 4,
      currency: 6
    })
    expect(detectCsvMapping(['Spalte A', 'Spalte B'])).toBeNull()
  })

  it('reads the rows, skipping ones without a date', () => {
    const entries = parseBankCsv(csv, detectCsvMapping(csvTable(csv).headers)!)
    expect(entries.map((e) => [e.bookingDate, e.amountCents, e.counterpartyIban])).toEqual([
      ['2026-12-01', 119000, 'DE89370400440532013000'],
      ['2026-12-02', -4000, '']
    ])
  })

  it('parses German and English amounts', () => {
    expect(parseAmountCents('-1.234,56')).toBe(-123456)
    expect(parseAmountCents('1,234.5')).toBe(123450)
    expect(parseAmountCents('1.234 €')).toBe(123400)
    expect(parseAmountCents('12-')).toBe(-1200)
    expect(parseAmountCents('abc')).toBeNull()
  })
})

describe('entryFingerprints', () => {
  it('tells two equal bookings apart and repeats on re-import', () => {
    const entry = parseCamt(CAMT)[1]
    const keys = entryFingerprints([entry, { ...entry }])
    expect(new Set(keys).size).toBe(2)
    expect(entryFingerprints([entry, { ...entry }])).toEqual(keys)
  })
})

describe('matchBooking', () => {
  const invoice = (
    id: number,
    reference: string,
    openCents: number,
    partyName = '',
    partyIban = ''
  ): OpenItem => ({
    kind: 'invoice',
    id,
    reference,
    openCents,
    partyName,
    partyIban
  })
  const booking = {
    amountCents: 119000,
    counterpartyName: 'Muster Band GbR',
    counterpartyIban: '',
    purpose: ''
  }

  it('is sure of the invoice number in the purpose, also for a partial payment', () => {
    const items = [invoice(1, '2026013', 238000), invoice(2, '2026014', 119000)]
    const [best] = matchBooking({ ...booking, purpose: 'RE 2026013 Anzahlung' }, items)
    expect(best).toMatchObject({ id: 1, sure: true })
  })

  it('is sure of an exact amount from the same IBAN', () => {
    const items = [
      invoice(1, '2026013', 119000, 'Andere', 'DE89370400440532013000'),
      invoice(2, '2026014', 119000)
    ]
    const result = matchBooking({ ...booking, counterpartyIban: SPACED_IBAN }, items)
    expect(result[0]).toMatchObject({ id: 1, sure: true })
    expect(result[1]).toMatchObject({ id: 2, sure: false })
  })

  it('only suggests when two items fit equally', () => {
    const items = [invoice(1, '1', 119000, 'Muster Band'), invoice(2, '2', 119000, 'Muster Band')]
    expect(matchBooking(booking, items).map((c) => c.sure)).toEqual([false, false])
  })

  it('matches money out to receipts only', () => {
    const items: OpenItem[] = [
      invoice(1, '', 4000, 'Beispiel Hotel'),
      {
        kind: 'receipt',
        id: 9,
        reference: 'H-77',
        openCents: 4000,
        partyName: 'Beispiel Hotel',
        partyIban: ''
      }
    ]
    const result = matchBooking(
      {
        amountCents: -4000,
        counterpartyName: 'Beispiel Hotel',
        counterpartyIban: '',
        purpose: 'Zimmer'
      },
      items
    )
    expect(result).toEqual([{ kind: 'receipt', id: 9, score: 4, sure: true }])
  })

  it('is not sure of one shared word, but of a name with its legal form', () => {
    const club = { ...booking, counterpartyName: 'Kulturverein Musterstadt' }
    const [other] = matchBooking(club, [invoice(1, '1', 119000, 'Kulturverein Beispielheim')])
    expect(other).toMatchObject({ id: 1, sure: false })
    const [same] = matchBooking(club, [invoice(2, '2', 119000, 'Kulturverein Musterstadt e.V.')])
    expect(same).toMatchObject({ id: 2, sure: true })
  })

  it('does not count a number inside a longer one', () => {
    expect(
      matchBooking({ ...booking, amountCents: 100, purpose: '120260131' }, [
        invoice(1, '2026013', 500)
      ])
    ).toEqual([])
  })
})

describe('paymentState', () => {
  it('is open, partial or paid', () => {
    expect(paymentState(0, 100)).toBe('open')
    expect(paymentState(50, 100)).toBe('partial')
    expect(paymentState(100, 100)).toBe('paid')
    expect(paymentState(100, -100)).toBe('paid')
    expect(paymentState(100, null)).toBe('open')
  })
})
