// English UI texts of income and expenses in the report, keyed by the German source string

export const reportEn: Record<string, string> = {
  'Reise & Hotel': 'Travel & hotel',
  'Technik & Equipment': 'Tech & equipment',
  'Gagen & Honorare': 'Fees & freelancers',
  'Software & Abos': 'Software & subscriptions',
  'Büro & Telefon': 'Office & phone',
  Miete: 'Rent',
  'Versicherung & Beiträge': 'Insurance & memberships',
  'Steuer & Beratung': 'Tax & advice',
  Bewirtung: 'Meals & hospitality',
  Wofür: 'Spent on',
  'Wofür: alle': 'Spent on: all',
  'Wie beim letzten Beleg: {{kind}}': 'As on the last receipt: {{kind}}',
  Budgets: 'Budgets',
  'Budgets gespeichert': 'Budgets saved',
  'Budgets nicht gespeichert': 'Budgets not saved',
  '{{kind}}: Das ist kein Betrag': '{{kind}}: this is not an amount',
  'Wie viel darf es im Monat höchstens sein? Für ein Quartal oder Jahr wird der Betrag hochgerechnet. Leer: kein Budget.':
    'How much may it be per month at most? For a quarter or year the amount is multiplied. Empty: no budget.',
  'Pro Monat': 'Per month',
  'Als Tabelle': 'As a table',
  'Alle {{count}} anzeigen': 'Show all {{count}}',
  '{{kind}}: {{cents}} ausgegeben, Budget {{limit}}.':
    '{{kind}}: {{cents}} spent, budget {{limit}}.',
  '{{name}} ist teurer geworden: zuletzt {{to}} statt {{from}}.':
    '{{name}} got more expensive: {{to}} last time instead of {{from}}.',
  '{{kind}}: {{cents}}, im Vorjahr {{previous}}.': '{{kind}}: {{cents}}, last year {{previous}}.',
  '{{percent}} % der Ausgaben gehen an {{name}} ({{cents}}).':
    '{{percent}} % of the expenses go to {{name}} ({{cents}}).',
  '{{name}} zahlt im Schnitt {{days}} Tage zu spät.':
    '{{name}} pays {{days}} days late on average.',
  '{{name}} hat überfällige Rechnungen: {{count}}.': '{{name}} has overdue invoices: {{count}}.',
  'Ausgaben ohne „Wofür“: {{count}}.': 'Expenses without “Spent on”: {{count}}.',
  'Ausgaben ohne Show oder Tour: {{count}}.': 'Expenses without a show or tour: {{count}}.',
  'Ohne Eurobetrag, nicht mitgezählt: {{count}}.':
    'Without an amount in euros, not counted: {{count}}.',
  'Belege ohne Datum, nicht mitgezählt: {{count}}.':
    'Receipts without a date, not counted: {{count}}.',
  'Was auffällt': 'What stands out',
  'endet nach Kosten bei {{result}}.': 'ends at {{result}} after costs.',
  'Nichts Auffälliges in diesem Zeitraum.': 'Nothing stands out in this period.',
  'Zu den Belegen': 'To the receipts',
  'Einzelne Posten': 'Single items',
  'Alles, was in den Zahlen oben steckt. So kommt es auch in die CSV-Datei.':
    'Everything behind the numbers above. The CSV file has the same items.',
  'Kunde / Lieferant': 'Customer / supplier',
  'Show / Tour': 'Show / tour',
  'Ohne Lieferant': 'No supplier',
  'Ohne Kunde': 'No customer',
  'Keine Rechnungen und Ausgaben in dieser Auswahl.': 'No invoices or expenses in this selection.',
  'Keine Rechnungen in dieser Auswahl.': 'No invoices in this selection.',
  'Keine Ausgaben in dieser Auswahl.': 'No expenses in this selection.',
  'Vorjahr bis {{date}}: {{amount}}': 'Last year up to {{date}}: {{amount}}',
  'Vorjahr: {{amount}}': 'Last year: {{amount}}',
  'Ganzes Jahr': 'Whole year',
  '{{number}}. Quartal': 'Quarter {{number}}',
  Kunde: 'Customer',
  'Alle Kunden': 'All customers',
  'Alle Lieferanten': 'All suppliers',
  'Einnahmen (Rechnungen, netto)': 'Income (invoices, net)',
  'Ausgaben (Belege und Reisen, brutto)': 'Expenses (receipts and trips, gross)',
  'Überblick, keine Gewinnermittlung fürs Finanzamt':
    'An overview, not a profit statement for the tax office',
  'Wofür gebe ich Geld aus?': 'What do I spend money on?',
  'An wen?': 'To whom?',
  'Von wem kommt Geld?': 'Who brings money in?',
  'Prozent: gegenüber dem Vorjahr. Ein Klick filtert.':
    'Percent: against last year. A click filters.',
  '{{amount}} über dem Budget von {{budget}}': '{{amount}} over the budget of {{budget}}',
  'Noch {{amount}} vom Budget von {{budget}}': '{{amount}} left of the budget of {{budget}}',
  'zahlt im Schnitt {{days}} Tage zu spät': 'pays {{days}} days late on average',
  'zahlt pünktlich': 'pays on time',
  'Wiederkehrende Kosten': 'Recurring costs',
  'Lieferanten mit ähnlichen Beträgen in mindestens drei Monaten eines Jahres':
    'Suppliers with similar amounts in at least three months of a year',
  'Keine wiederkehrenden Kosten gefunden.': 'No recurring costs found.',
  Zuletzt: 'Last',
  'Ø pro Monat': 'Avg. per month',
  'In 12 Monaten': 'In 12 months',
  'Ergebnis je Band': 'Result per band',
  'Eine Ausgabe zählt für eine Band, wenn der Beleg unter „Kosten für“ einer Show oder Tour zugeordnet ist.':
    'An expense counts for a band when its receipt is assigned to a show or tour under “Costs for”.',
  Ausblick: 'Outlook',
  'Die nächsten drei Monate, unabhängig von Zeitraum und Filtern':
    'The next three months, whatever the period and filters',
  'Offene Rechnungen (brutto)': 'Open invoices (gross)',
  'Gagen ohne Rechnung (netto)': 'Fees without an invoice (net)',
  'Rechnungen zählen im Monat ihrer Fälligkeit, überfällige im laufenden Monat. Gagen sind bestätigte Shows ohne Rechnung, im Monat der Show.':
    'Invoices count in the month they are due, overdue ones in this month. Fees are confirmed shows without an invoice, in the month of the show.',
  'Was reinkommt, wofür Geld rausgeht und was sich lohnt.':
    'What comes in, what money is spent on, and what pays off.',
  'Einnahmen & Ausgaben': 'Income & expenses',
  'Shows & Rechnungen': 'Shows & invoices',
  'Gagen zählen, sobald die Show bestätigt ist. Beträge netto in Euro.':
    'Fees count once the show is confirmed. Net amounts in euros.'
}
