// #254: English UI texts of invoice, keyed by the German source string (see ../translate.ts)

export const invoiceEn: Record<string, string> = {
  'Einstellung gespeichert': 'Setting saved',
  'Einstellung konnte nicht gespeichert werden': 'Setting could not be saved',
  'Nächste Kundennummer muss eine ganze Zahl ≥ 1 sein':
    'Next customer number must be a whole number ≥ 1',
  Kundennummern: 'Customer numbers',
  'Ein Kunde erhält seine Kundennummer mit der ersten gestellten Rechnung. Vergebene Nummern (eingetragen oder aus DATEV übernommen) werden übersprungen.':
    'A customer gets its customer number with the first issued invoice. Numbers already in use (entered or taken over from DATEV) are skipped.',
  'Nächste Kundennummer': 'Next customer number',
  'Bitte zuerst eine Firma auswählen': 'Please choose a company first',
  'DATEV-Adressen gespeichert': 'DATEV addresses saved',
  'DATEV-Adressen konnten nicht gespeichert werden': 'DATEV addresses could not be saved',
  'gibt jeder Firma eine Upload-Mail-Adresse pro Belegkategorie und legt einen Beleg nach der Adresse ab, an die er geht. „An DATEV übergeben“ schickt das Rechnungs-PDF an die dort gewählte Kategorie, sonst an Rechnungsausgang. Gesendet wird vom Konto unter E-Mail › „Senden von“ – diese Absenderadresse muss in DATEV Upload Mail freigegeben sein.':
    'gives every company one upload mail address per receipt category and files a receipt by the address it is sent to. “Hand over to DATEV” sends the invoice PDF to the category chosen there, otherwise to outgoing invoices. It is sent from the account under Email › “Send from” – this sender address must be approved in DATEV Upload Mail.',
  'Firma (DATEV-Mandant)': 'Company (DATEV client)',
  'Adresse aus {{datevOnline}}': 'Address from {{datevOnline}}',
  'Noch nicht an DATEV übergeben': 'Not handed over to DATEV yet',
  'Gestellt am': 'Issued on',
  'An DATEV übergeben…': 'Hand over to DATEV…',
  'An DATEV übergeben am {{formatShortDate}} ({{category}})':
    'Handed over to DATEV on {{formatShortDate}} ({{category}})',
  'Übergabe an DATEV wird bestätigt ({{category}})':
    'Handover to DATEV being confirmed ({{category}})',
  'Ab 2028 Pflicht für Rechnungen an Firmen im Inland; Empfänger müssen sie schon jetzt annehmen können.':
    'Mandatory from 2028 for invoices to companies in Germany; recipients must already be able to accept them.',
  'E-Rechnung (ZUGFeRD) in PDF einbetten': 'Embed e-invoice (ZUGFeRD) in PDF',
  '„Als PDF speichern“ legt bei gestellten Rechnungen die E-Rechnung (ZUGFeRD/Factur-X, EN 16931) ins PDF. Das PDF sieht gleich aus; Buchhaltungsprogramme lesen die Daten direkt. Fehlen Angaben, zeigt die Rechnung, welche – das PDF wird dann ohne E-Rechnung gespeichert.':
    'For issued invoices, “Save as PDF” puts the e-invoice (ZUGFeRD/Factur-X, EN 16931) into the PDF. The PDF looks the same; accounting programs read the data directly. If details are missing, the invoice shows which ones – the PDF is then saved without e-invoice.',
  '{{name}} vollständig – das PDF erhält sie, sobald die Rechnung gestellt ist.':
    '{{name}} complete – the PDF gets it as soon as the invoice is issued.',
  '{{name}} vollständig – „Als PDF speichern“ bettet sie ins PDF ein (ZUGFeRD).':
    '{{name}} complete – “Save as PDF” embeds it in the PDF (ZUGFeRD).',
  'Stornierte Rechnungen erhalten keine E-Rechnung mehr – die Stornorechnung hat ihre eigene.':
    'Cancelled invoices no longer get an e-invoice – the cancellation invoice has its own.',
  'Für die': 'For the',
  'Ohne diese Angaben wird das PDF ohne E-Rechnung gespeichert.':
    'Without these details, the PDF is saved without e-invoice.',
  'Erneut an DATEV übergeben?': 'Hand over to DATEV again?',
  'Erneut übergeben': 'Hand over again',
  'Übergabe an DATEV fehlgeschlagen': 'Handover to DATEV failed',
  'An DATEV übergeben': 'Hand over to DATEV',
  'Ein Entwurf geht nicht an DATEV – die Rechnung zuerst stellen':
    'A draft does not go to DATEV – issue the invoice first',
  'PDF an {{datevOnline}} übergeben': 'Hand PDF over to {{datevOnline}}',
  'Wird übergeben…': 'Handing over…',
  'Als „In DATEV erstellt“ markiert (Nr. {{invoiceNumber}})':
    'Marked as “Created in DATEV” (no. {{invoiceNumber}})',
  'Markierung „In DATEV erstellt“ entfernt': 'Mark “Created in DATEV” removed',
  'In DATEV erstellt. Die Rechnung wird nicht von hier an DATEV übergeben.':
    'Created in DATEV. The invoice is not handed over to DATEV from here.',
  'Markierung entfernen': 'Remove mark',
  'Schon direkt in DATEV geschrieben? Dann hier markieren, damit sie nicht doppelt übergeben wird.':
    'Already written directly in DATEV? Then mark it here so it is not handed over twice.',
  'Entwurf gespeichert': 'Draft saved',
  'Entwurf vervollständigen': 'Complete draft',
  'Rechnung {{invoiceNumberLabel}} gestellt': 'Invoice {{invoiceNumberLabel}} issued',
  Anzeigen: 'Show',
  'Rechnung konnte nicht gespeichert werden': 'Invoice could not be saved',
  'Entwurf bearbeiten': 'Edit draft',
  'Details, Empfänger, Verknüpfung und Positionen des Entwurfs bearbeiten.':
    "Edit the draft's details, recipient, link and line items.",
  'Rechnung nicht gefunden.': 'Invoice not found.',
  'Rechnung wird geladen…': 'Loading invoice…',
  'E-Rechnung: Käuferreferenz, XRechnung': 'E-invoice: buyer reference, XRechnung',
  'Käuferreferenz / Leitweg-ID (optional)': 'Buyer reference / Leitweg-ID (optional)',
  'Bestell- oder Referenznummer des Empfängers; bei Behörden die Leitweg-ID. Steht in der E-Rechnung.':
    "The recipient's order or reference number; for authorities the Leitweg-ID. Appears in the e-invoice.",
  'XRechnung (öffentlicher Auftraggeber)': 'XRechnung (public sector client)',
  'Für Behörden und andere öffentliche Stellen: braucht die Leitweg-ID, einen Ansprechpartner mit Telefon und E-Mail, die IBAN und die E-Mail des Empfängers. Das PDF enthält dann die XRechnung; für Portale lässt sie sich auch als XML speichern.':
    "For authorities and other public bodies: needs the Leitweg-ID, a contact person with phone and email, the IBAN and the recipient's email. The PDF then contains the XRechnung; for portals it can also be saved as XML.",
  'Zahlungserinnerung per E-Mail senden': 'Send payment reminder by email',
  'Mahnung per E-Mail senden': 'Send overdue notice by email',
  'E-Mail nicht gesendet': 'Email not sent',
  'E-Mail gesendet': 'Email sent',
  'PDF ohne E-Rechnung – es fehlt: {{missing}}': 'PDF without e-invoice – missing: {{missing}}',
  'Per E-Mail senden': 'Send by email',
  '„Per E-Mail senden“ auf Rechnungen, Zahlungserinnerungen, Mahnungen und Verträgen öffnet die E-Mail mit dem PDF im Anhang. Sie prüfen und senden sie in Bookingium; eine gesendete Rechnung gilt danach als versendet.':
    '“Send by email” on invoices, payment reminders, overdue notices and contracts opens the email with the PDF attached. You check and send it in Bookingium; a sent invoice then counts as sent.',
  'Senden von': 'Send from',
  'Konto wählen': 'Choose account',
  'Noch kein E-Mail-Konto, das senden kann – unten unter „E-Mail-Konten“ hinzufügen.':
    'No email account that can send yet – add one below under “Email accounts”.',
  Sonstige: 'Other',
  'Bitte eine Empfänger-Band auswählen': 'Please choose a recipient band',
  'Bitte eine Empfänger-Person auswählen': 'Please choose a recipient person',
  'Bitte einen Empfängernamen eingeben': 'Please enter a recipient name',
  Leistungsposition: 'Line item',
  Positionen: 'Line items',
  'Position hinzufügen': 'Add line item',
  'Ohne Bezeichnung': 'Without description',
  '% MwSt.,': '% VAT,',
  Netto: 'Net',
  '· Brutto': '· Gross',
  'Position #{{value}} bearbeiten': 'Edit line item #{{value}}',
  Beschreibung: 'Description',
  Menge: 'Quantity',
  Einheit: 'Unit',
  'Netto-Einzelpreis': 'Net unit price',
  'MwSt. %': 'VAT %',
  Steuerschlüssel: 'Tax code',
  Zurücksetzen: 'Reset',
  'Position speichern': 'Save line item',
  'Antwort erhalten': 'Reply received',
  'E-Mails zur Rechnung': 'Emails about the invoice',
  Antwort: 'Reply',
  Gesendet: 'Sent',
  'An {{fromEmail}}': 'To {{fromEmail}}',
  'Fortlaufend (1040, 1041, …)': 'Sequential (1040, 1041, …)',
  'Nächste Nummer muss eine ganze Zahl ≥ 1 sein, die Stellen 1 bis 9':
    'Next number must be a whole number ≥ 1, digits 1 to 9',
  'Rechnungsnummerierung aktualisiert': 'Invoice numbering updated',
  'Einstellungen konnten nicht aktualisiert werden': 'Settings could not be updated',
  Rechnungsnummerierung: 'Invoice numbering',
  'Wie die gestellten Rechnungen der gewählten Firma nummeriert werden. Beim Wechsel von DATEV hier die Nummer eintragen, die auf DATEVs letzte Rechnung folgt. Das Rechnungsdatum kann nicht vor dem der letzten gestellten Rechnung liegen.':
    "How the chosen company's issued invoices are numbered. When switching from DATEV, enter the number that follows DATEV's last invoice. The invoice date cannot be before that of the last issued invoice.",
  Format: 'Format',
  'Nächste laufende Nummer': 'Next sequential number',
  'Nächste Rechnungsnummer': 'Next invoice number',
  Stellen: 'Digits',
  'Jedes Jahr bei 1 beginnen': 'Start at 1 every year',
  'Die nächste gestellte Rechnung erhält die Nummer {{preview}}.':
    'The next issued invoice gets number {{preview}}.',
  'Bitte gültige Werte eintragen.': 'Please enter valid values.',
  Rechnungsempfänger: 'Invoice recipient',
  'Wer wird belastet? Zahlt diese Rechnung.': 'Who is charged? Pays this invoice.',
  'Empfänger-Firma': 'Recipient company',
  Automatisch: 'Automatic',
  'Empfänger-Band': 'Recipient band',
  'Band auswählen': 'Choose band',
  'Empfänger-Person': 'Recipient person',
  'Person auswählen': 'Choose person',
  Empfängername: 'Recipient name',
  'Empfängername eingeben': 'Enter recipient name',
  'Entwurf gelöscht': 'Draft deleted',
  'Rechnung konnte nicht gelöscht werden': 'Invoice could not be deleted',
  'Drucken / Als PDF speichern': 'Print / save as PDF',
  'Entwurf löschen': 'Delete draft',
  'Gestellte Rechnungen können nicht gelöscht werden – bitte stornieren':
    'Issued invoices cannot be deleted – please cancel them',
  '{{invoiceNumberLabel}} löschen?': 'Delete {{invoiceNumberLabel}}?',
  'Der Entwurf wird endgültig entfernt.': 'The draft is removed permanently.',
  'Storno zu #{{cancelsInvoiceNumber}}': 'Cancellation of #{{cancelsInvoiceNumber}}',
  Stornorechnung: 'Cancellation invoice',
  'Zwischensumme netto': 'Subtotal net',
  Steuerbetrag: 'Tax amount',
  'Gesamt brutto': 'Total gross',
  Zahlungserinnerung: 'Payment reminder',
  Mahnung: 'Overdue notice',
  'Überfällige Rechnungen': 'Overdue invoices',
  'Fällig seit {{germanDate}}': 'Due since {{germanDate}}',
  'Als überfällig markiert': 'Marked as overdue',
  'Zahlung per QR-Code': 'Payment by QR code',
  'Banking-Apps füllen die Überweisung aus dem QR-Code aus (EPC-QR-Code, „GiroCode“).':
    'Banking apps fill in the transfer from the QR code (EPC QR code, “GiroCode”).',
  'QR-Code zum Bezahlen auf Rechnungen': 'QR code for payment on invoices',
  'Gestellte Rechnungen in Euro bekommen unter dem Gesamtbetrag einen QR-Code mit Empfänger, IBAN, Betrag und Rechnungsnummer als Verwendungszweck. Ohne gültige IBAN der eigenen Firma, bei Entwürfen, stornierten Rechnungen und Stornorechnungen entfällt er.':
    'Issued invoices in euros get a QR code below the total with recipient, IBAN, amount and invoice number as reference. Without a valid IBAN of the own company, and for drafts, cancelled invoices and cancellation invoices, it is left out.',
  Rechnungen: 'Invoices',
  'Nr.': 'No.',
  Betrag: 'Amount',
  'Diese Rechnung wurde in DATEV erstellt. Bitte stornieren Sie sie auch in DATEV und tragen Sie hier die Nummer der Stornorechnung aus DATEV ein. Die Stornorechnung wird dann nicht von hier an DATEV übergeben. Das lässt sich nicht rückgängig machen.':
    'This invoice was created in DATEV. Please cancel it in DATEV as well and enter the number of the cancellation invoice from DATEV here. The cancellation invoice will then not be handed over to DATEV from here. This cannot be undone.',
  'Nummer der Stornorechnung aus DATEV': 'Number of the cancellation invoice from DATEV',
  Mahnungen: 'Overdue notices',
  'Was eine Mahnung zusätzlich verlangt. Jede Mahnung zählt mit (1. Mahnung, 2. Mahnung …); die Zahlungserinnerung davor bleibt ohne Kosten.':
    'What an overdue notice adds. Each notice is numbered (notice 1, notice 2 …); the payment reminder before it stays free of charge.',
  Mahngebühr: 'Dunning fee',
  Verzugszinsen: 'Default interest',
  '% pro Jahr': '% a year',
  'Leer oder 0 lässt es weg. Unter Firmen sind es meist 9 Prozentpunkte über dem Basiszinssatz der Bundesbank (§ 288 BGB), gerechnet ab Fälligkeit. Die Mahnung nennt dann Gebühr, Zinsen und den neuen Gesamtbetrag über den Platzhalter {Mahnkosten}.':
    'Empty or 0 leaves it out. Between businesses it is usually 9 points above the Bundesbank base rate (§ 288 BGB), counted from the due date. The notice then states fee, interest and the new total through the placeholder {Mahnkosten}.'
}
