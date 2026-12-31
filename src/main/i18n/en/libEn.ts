// #254: English UI texts of lib, keyed by the German source string (see ../translate.ts)

export const libEn: Record<string, string> = {
  'Optionen: Ein ausstehendes Event bekommt „Option bis“ und einen Rang (1. Option, 2. Option). Drei Tage vor Ablauf erinnert „Offene Punkte“ daran. Liegt an dem Tag schon eine Show oder ein Sperrtermin der Band, warnt Bookingium beim Anlegen.':
    'Options: a pending event gets “Option until” and a rank (1st option, 2nd option). Three days before it runs out, “Open items” reminds you. If the band already has a show or a blocked date that day, Bookingium warns while you create it.',
  'Belegungsplan (Menü Planung): alle Bands eines Monats mit Shows, Optionen, Agenturbuchungen und Sperrterminen. Doppelt belegte Tage sind rot umrandet, ein Klick auf einen freien Tag legt dort ein Event an.':
    'Availability (Planning menu): every band for a month with shows, options, agency bookings and blocked dates. Days booked twice have a red outline; a click on a free day creates an event there.',
  'Angebot: Für ein ausstehendes Event druckt „Angebot“ die Konditionen mit Gültigkeit (bis zum Optionsdatum, sonst 14 Tage), auf Deutsch oder Englisch.':
    'Offer: for a pending event, “Offer” prints the terms with how long they stand (until the option date, otherwise 14 days), in German or English.',
  'Mahnungen werden nummeriert (1. Mahnung, 2. Mahnung …) und nennen auf Wunsch Mahngebühr und Verzugszinsen – einzustellen unter Einstellungen › Rechnungen.':
    'Overdue notices are numbered (notice 1, notice 2 …) and, if you like, state a dunning fee and default interest – set under Settings › Invoices.',
  'Auswertung (Menü Finanzen): Shows, Gagen, Abgerechnetes und Offenes eines Jahres, je Band und Monat. Bands im Ausland zeigen im Geld-Tab die Abzugsteuer nach § 50a EStG.':
    'Report (Finance menu): shows, fees, invoiced and open amounts of a year, per band and month. For bands abroad, the money tab shows the withholding tax under § 50a EStG.',
  'Serientermine aus einer Einladung lassen sich für ein Jahr übernehmen. Das Dashboard zeigt seine Zahlen groß, ein Klick führt zur gefilterten Liste; in schmalen Fenstern klappt das Menü auf Symbole ein.':
    'Recurring invitations can be taken over for a year. The dashboard shows its numbers large and a click opens the filtered list; in narrow windows the menu collapses to icons.',
  'Marketing-Atlas: Der Import erkennt Kontakte zuerst an der E-Mail, zeigt vorher, was neu, geändert, weggefallen oder umbenannt ist, und lässt sich einmal rückgängig machen. Gibt es einen Namen mehrfach, wählt man den passenden Eintrag selbst.':
    'Marketing atlas: the import recognises contacts by email first, shows beforehand what is new, changed, dropped or renamed, and can be undone once. If a name exists several times, you pick the right entry yourself.',
  'Atlas-Liste mit Filtern (Priorität, Land, Qualität, Kontakt, Maßnahme), Sortierung, Mehrfachauswahl für den Status, CSV-Export und einer Karte. „Nachfassen“ markiert Anfragen, die seit 14 Tagen offen sind. Im Marketing-Tab steht jetzt „Maßnahmen“ vorn.':
    'Atlas list with filters (priority, country, quality, contact, measure), sorting, multiple selection for the status, CSV export and a map. “Follow up” marks requests open for 14 days. The marketing tab now shows “Measures” first.',
  'Dashboard › Offene Punkte: „Auswählen“ markiert mehrere oder alle Punkte auf einmal als extern erledigt, mit „Rückgängig“. Auf der Seite des Events lässt sich jeder Haken wieder entfernen, z. B. wenn doch noch eine Abrechnung kommt.':
    'Dashboard › Open points: “Select” marks several or all points as done externally at once, with “Undo”. Each tick can be removed again on the event page, e.g. if a settlement still comes in.',
  'Releases (Menü Planung): die Labelcopy jedes Releases an einem Ort – Produkte mit UPC/EAN und Katalognummer, Tracks mit ISRC und Dauer, Credits und die Urheber mit ihren Anteilen. Jede Band hat dazu einen Tab „Releases“.':
    'Releases (Planning menu): the label copy of every release in one place – products with UPC/EAN and catalogue number, tracks with ISRC and duration, credits and the writers with their shares. Every band has a “Releases” tab for it.',
  'Labelcopy einlesen: Excel-Vorlagen von Labels und der PDF-Report von OpenPlay werden gelesen. Eine Vorschau zeigt, was neu ist und was abweicht; das passende Release wird über UPC, Katalognummer oder ISRC gefunden und die Datei am Release abgelegt.':
    'Read label copy: Excel templates from labels and the OpenPlay PDF report are read. A preview shows what is new and what differs; the matching release is found by UPC, catalogue number or ISRC, and the file is filed at the release.',
  'Das Budget aus der Labelcopy wird auf Wunsch zu Marketing-Maßnahmen des Releases – mit „Zahlt: Label“. Die Kosten im Marketing-Tab zeigen eigene Ausgaben und extern Bezahltes jetzt getrennt.':
    'On request, the budget from the label copy becomes marketing measures of the release – “Paid by: label”. The costs in the Marketing tab now show our own spending apart from what others pay.',
  'Abonnierte Kalender: Einstellungen › Kalender nimmt die ICS- oder webcal-Adresse eines Google-, iCloud- oder Outlook-Kalenders. Seine Termine erscheinen im Bookingium-Kalender, nur zum Ansehen, mit eigener Farbe und auch als Serie.':
    'Subscribed calendars: Settings › Calendar takes the ICS or webcal address of a Google, iCloud or Outlook calendar. Its entries show in the Bookingium calendar, read-only, in a color of their own and as series too.',
  'Bookingium in Outlook, Google oder Apple abonnieren: Die Kalender-Datei in einem OneDrive- oder Dropbox-Ordner teilen und den Link einfügen – Bookingium macht daraus die Abo-Adresse und prüft, ob die Datei darüber erreichbar und aktuell ist.':
    'Subscribe to Bookingium in Outlook, Google or Apple: share the calendar file in a OneDrive or Dropbox folder and paste the link – Bookingium turns it into the subscription address and checks that the file is reachable and current through it.',
  'Mitarbeiterzugang: Einstellungen › Allgemein sperrt auf einem Computer die firmeninternen Bereiche (DATEV, eigene Firma und Rechnungseinstellungen, Import von Listen, Sicherung, Abgleich-Einrichtung), auf Wunsch mit PIN zum Entsperren.':
    'Staff access: Settings › General locks the company-internal areas on a computer (DATEV, own company and invoice settings, list import, backup, sync setup), optionally with a PIN to unlock.',
  'Mitarbeiter: Einstellungen › Daten › Mitarbeiter gibt jedem Mitarbeiter einen eigenen Abgleich-Ordner mit nur freigegebenen Daten – alle Kontakte, die Events freigegebener Bands und was einzeln freigegeben ist. Rechnungen legt er nur als Entwurf an.':
    'Staff: Settings › Data › Staff gives every staff member a sync folder of their own with shared data only – all contacts, the events of shared bands and whatever is shared individually. They create invoices as drafts only.',
  '„Mitarbeiter“ an Band, Event, Rechnung, Managementvertrag, Abrechnung und Dokument: pro Mitarbeiter freigeben oder als intern markieren. Managementverträge, Rechnungen und Abrechnungen bleiben intern, bis sie freigegeben werden.':
    '“Staff” on bands, events, invoices, management contracts, settlements and documents: share per staff member or mark as internal. Management contracts, invoices and settlements stay internal until they are shared.',
  'Booking-Archiv einlesen (Import-Menü): alte Booking-Ordner einer Band auf einmal. Events, Festivals und Firmen werden gefunden oder angelegt, bestehende nur in leeren Feldern ergänzt; wahlweise werden Verträge und Rechnungen abgelegt.':
    "Read booking archive (Import menu): a band's old booking folders at once. Events, festivals and companies are found or created, existing ones only get empty fields filled; contracts and invoices can be filed too.",
  'Show-Ordner und Vertrag lesen auch eigene Rechnungen (Rechnungsempfänger mit USt-IdNr. wird Rechnungsfirma), Word- und Pages-Dateien sowie KSK- und Steuernummer. Pässe, Tickets und Visa werden nie abgelegt.':
    'Show folders and contracts also read your own invoices (the recipient with VAT ID becomes the billing company), Word and Pages files, and KSK and tax numbers. Passports, tickets and visas are never filed.',
  'Verlags- und Labelverträge je Band (Band › Geld), auf Deutsch und Englisch, nach Mustervorlagen.':
    'Publishing and label agreements per band (Band › Money), in German and English, from model templates.',
  'Der englische Auftrittsvertrag folgt jetzt geprüften englischen Vorlagen (Concert Performance Agreement).':
    'The English concert contract now follows reviewed English templates (Concert Performance Agreement).',
  'Vertrag einlesen: Einen Vertrag beim Event hochladen, und Veranstalter (Firma, Adresse, USt-IdNr.), Ansprechpartner mit Telefon und E-Mail sowie die Gage werden zum Übernehmen vorgeschlagen. Neue Firmen und Personen werden angelegt und mit dem Event verbunden.':
    'Read contract: upload a contract to the event, and the promoter (company, address, VAT ID), the contact with phone and e-mail and the fee are suggested to take over. New companies and people are created and linked to the event.',
  'Verträge und Dokumente lassen sich Firmen, Personen, Clubs, Festivals, Bands und Events zuordnen („Zuordnen“ am Dokument). Deren Seiten zeigen sie unter „Verträge & Dokumente“, zusammen mit den Dateien ihrer Events – mit Suche.':
    'Contracts and documents can be assigned to companies, people, clubs, festivals, bands and events (“Assign” on the document). Their pages show them under “Contracts & documents”, together with the files of their events – with a search.',
  'Touren nachträglich bearbeiten: Auf der Tour-Seite umbenennen und per Häkchen Shows hinzufügen oder herausnehmen, „Neue Tour“ stellt eine Tour aus vorhandenen Shows zusammen.':
    'Edit tours afterwards: rename them on the tour page and tick shows to add or remove them; “New tour” puts a tour together from existing shows.',
  'Show-Ordner unterscheidet Club und Festival. Hat das Event noch keinen Club und kein Festival, wird das in den Dateien genannte zugeordnet oder mit Adresse und Kapazität angelegt.':
    'The show folder tells clubs and festivals apart. If the event has no club or festival yet, the one named in the files is assigned or created with address and capacity.',
  'Konzertabrechnungen in Fremdwährung (z. B. Pfund): Beträge in der Währung der Abrechnung, die Managementbeteiligung in Euro zum eingetragenen Kurs.':
    'Statements in a foreign currency (e.g. pounds): amounts in the statement’s currency, the management share in euros at the entered rate.',
  'Auch die Abrechnung lässt sich als „extern erledigt“ abhaken, mit der Datei des Veranstalters.':
    'The statement can be ticked as “done externally” too, with the promoter’s file.',
  'Show-Ordner einlesen: Am Event den Ordner der Agentur (Day-/Infosheet, Club-Infos, Mails, Pläne) hineinziehen. Tagesablauf, Ticketpreis, Kapazität, Hotel und Ansprechpartner werden zum Übernehmen vorgeschlagen, die Dateien beim Event oder Club abgelegt.':
    "Read show folder: drag the agency's folder (day/info sheet, club info, mails, plans) onto the event. Schedule, ticket price, capacity, hotel and contacts are suggested to take over, the files are filed at the event or the club.",
  'Dateien lassen sich überall hineinziehen, wo man sie auswählen kann: Importe, Abrechnung, Logo und Unterschrift, Mail-Anhänge und Reisebelege.':
    'Files can be dragged in wherever they can be chosen: imports, statement, logo and signature, mail attachments and trip receipts.',
  'Englische Oberfläche: Einstellungen › Allgemein › Darstellung schaltet je Computer auf Englisch um. Rechnungen und Verträge lassen sich beim Drucken auf Deutsch oder Englisch ausgeben.':
    'English interface: Settings › General › Appearance switches to English per computer. Invoices and contracts can be printed in German or English.',
  'Eine gespeicherte Abrechnung trägt die abgerechneten Tickets auch als Verkaufsmeldung ein.':
    'A saved statement also records the tickets settled as a sales report.',
  'Events: neue Spalte „Ort“, vergangene Events heller. Vertrag, Vorkasse, Rechnung, Hotel, Advancing und Ticketmeldung lassen sich als „extern erledigt“ abhaken.':
    'Events: new “City” column, past events lighter. Contract, advance payment, invoice, hotel, advancing and ticket report can be ticked as “done externally”.',
  'Clubs zeigen die Ansprechpartner ihrer Firma; eine gleichnamige Firma lässt sich mit einem Klick verknüpfen. Einstellungen › Daten listet doppelte Einträge zum Zusammenführen.':
    'Clubs show the contacts of their company; a company of the same name can be linked with one click. Settings › Data lists duplicate entries to merge.',
  'Abgleich: Jeder Computer zeigt „zuletzt gesehen“. Kommt von den anderen lange nichts an, weist ein Hinweis auf OneDrive, Dropbox oder Google Drive hin.':
    'Sync: every computer shows “last seen”. When nothing arrives from the others for a long time, a hint points to OneDrive, Dropbox or Google Drive.',
  'Diese Aktion kann nicht rückgängig gemacht werden.': 'This action cannot be undone.',
  'Component stack:{{componentStack}}': 'Component stack:{{componentStack}}',
  Morgen: 'Tomorrow',
  'Überfällig seit {{germanDate}}': 'Overdue since {{germanDate}}',
  Heute: 'Today',
  'Erledigt am {{germanDate}}': 'Done on {{germanDate}}',
  'Antwort erhalten am {{germanDate}}': 'Reply received on {{germanDate}}',
  'Wieder offen (gestellt)': 'Open again (issued)',
  Gestellt: 'Issued',
  'Gestellt als Storno zu': 'Issued as cancellation of',
  'Als bezahlt markiert': 'Marked as paid',
  'Stornorechnung {{invoiceNumberLabel}}': 'Cancellation invoice {{invoiceNumberLabel}}',
  Entwurf: 'Draft',
  'Übergabe an DATEV wird bestätigt': 'Handover to DATEV being confirmed',
  '{{value}}, an {{to}}': '{{value}}, to {{to}}',
  Angelegt: 'Created',
  überfällig: 'overdue',
  'Rechnung #{{invoiceNumber}}': 'Invoice #{{invoiceNumber}}',
  'E-Mail erstellt am {{day}}{{value}}': 'Email created on {{day}}{{value}}',
  'E-Mail erstellt': 'Email created',
  'Zahlungserinnerung erstellt': 'Payment reminder created',
  'Mahnung erstellt': 'Overdue notice created',
  'Zahlungserinnerung senden…': 'Send payment reminder…',
  'Mahnung senden…': 'Send overdue notice…',
  'Keine (nur auf diesem Computer)': 'None (this computer only)',
  'Meist passt die Verschlüsselung nicht zum Port (SSL/TLS: 993, STARTTLS: 143).':
    'Usually the encryption does not match the port (SSL/TLS: 993, STARTTLS: 143).',
  'Server nicht gefunden. Bitte den Servernamen prüfen.':
    'Server not found. Please check the server name.',
  'Der Server ist erreichbar, aber an diesem Port antwortet kein Mailserver. Bitte den Port prüfen.':
    'The server is reachable, but no mail server answers on this port. Please check the port.',
  'Keine Antwort vom Server. Internetverbindung, Servername und Port prüfen.':
    'No answer from the server. Check the internet connection, server name and port.',
  'Verbunden, aber es meldet sich kein Mailserver. {{PORT_HINT}}':
    'Connected, but no mail server responds. {{PORT_HINT}}',
  'Die verschlüsselte Verbindung kam nicht zustande. {{PORT_HINT}}':
    'The encrypted connection could not be established. {{PORT_HINT}}',
  'Das Zertifikat des Servers ist nicht vertrauenswürdig. Bitte den Servernamen prüfen.':
    "The server's certificate is not trusted. Please check the server name.",
  'Der Server bietet kein STARTTLS an. Bitte SSL/TLS mit Port 993 wählen.':
    'The server does not offer STARTTLS. Please choose SSL/TLS with port 993.',
  'Anmeldung abgelehnt: Benutzername oder Passwort stimmt nicht.':
    'Sign-in rejected: user name or password is wrong.',
  'Die Verbindung ist fehlgeschlagen.': 'The connection failed.',
  '1 Ordner': '1 folder',
  '{{folderCount}} Ordner': '{{folderCount}} folders',
  ', davon {{subscribedCount}} abonniert': ', {{subscribedCount}} of them subscribed',
  'Verbindung erfolgreich: {{folders}} gefunden{{subscribed}} ({{seconds}}).':
    'Connection successful: {{folders}} found{{subscribed}} ({{seconds}}).',
  'Server-Funktionen: {{capabilities}}': 'Server capabilities: {{capabilities}}',
  'Rechnung (Druckansicht)': 'Invoice (print view)',
  'Vertrag (Druckansicht)': 'Contract (print view)',
  'Managementvertrag (Druckansicht)': 'Management contract (print view)',
  gelöscht: 'deleted',
  '{{name}} wurde {{value}}.': '{{name}} was {{value}}.',
  '„{{name}}“ löschen?': 'Delete “{{name}}”?',
  'Schneller ans Ziel': 'Get there faster',
  'Alt+1 bis Alt+0 springen zu den wichtigsten Seiten, Strg+K sucht alles (Einträge, Seiten und Aktionen). Die Übersicht aller Tastenkürzel öffnet das Tastatur-Symbol oben rechts.':
    'Alt+1 to Alt+0 jump to the most important pages, Ctrl+K searches everything (entries, pages and actions). The keyboard icon at the top right opens the overview of all shortcuts.',
  'Der Stand der Show auf einen Blick': "The show's status at a glance",
  'Die Kacheln oben zeigen Gage, Vertrag, Rechnung, Advancing und Tickets. Ein Klick führt zum Bereich, wo man es ändert. „Bearbeiten“ schaltet alle Bereiche zugleich in den Bearbeitungsmodus, „Alles speichern“ sichert sie gemeinsam.':
    'The tiles at the top show fee, contract, invoice, advancing and tickets. A click leads to the section where you change it. “Edit” switches all sections into edit mode at once, “Save all” saves them together.',
  'Erinnern und aufräumen': 'Remind and tidy up',
  '„Wiedervorlage“ legt eine Erinnerung zu diesem Eintrag an, sie erscheint am Tag auf dem Dashboard. Ist ein Eintrag doppelt angelegt, führt „…“ › „Zusammenführen“ beide zusammen, mit allen Events, Rechnungen und Dokumenten.':
    '“Follow-up” creates a reminder for this entry; it appears on the dashboard on the day. If an entry exists twice, “…” › “Merge” combines both, with all events, invoices and documents.',
  'Wo passt noch eine Show?': 'Where does another show fit?',
  '„Alle Kreise hervorheben“ füllt jeden Gebietsschutz halb durchsichtig. Wo sich Kreise überlappen, wird es dunkler; wo die Karte frei bleibt, blockiert keine Show. „Anfrage prüfen“ zeigt für einen Club und ein Datum, was eine Buchung blockieren würde.':
    '“Highlight all circles” fills every radius clause semi-transparently. Where circles overlap, it gets darker; where the map stays clear, no show blocks. “Check request” shows for a club and a date what a booking would block.',
  'Maßnahmen und Atlas': 'Actions and atlas',
  'Maßnahmen sind, was gebucht ist (Radiospots, Plakate …), mit Kosten, Beleg und Rechnung. Der Atlas ist die Recherche (Radios, Presse, Festivals …), er wird aus einer Datei eingespielt und über „Atlas aktualisieren…“ erneuert, ohne Status und Notizen zu verlieren.':
    'Actions are what is booked (radio spots, posters …), with costs, receipt and invoice. The atlas is the research (radios, press, festivals …); it is loaded from a file and renewed via “Update atlas…” without losing status and notes.',
  'Rechnungen aus DATEV': 'Invoices from DATEV',
  'Ist eine Rechnung schon in DATEV geschrieben, im Formular „Rechnung schon in DATEV erstellt“ wählen und die DATEV-Nummer eintragen. Bookingium zählt danach oberhalb weiter, so gibt es keine Nummer doppelt.':
    'If an invoice has already been written in DATEV, choose “Invoice already created in DATEV” in the form and enter the DATEV number. Bookingium then continues counting above it, so no number appears twice.',
  'Import ohne Dopplungen': 'Import without duplicates',
  'Vorhandene Firmen und Personen werden am Namen bzw. an der E-Mail erkannt und nur ergänzt. Die Vorschau zeigt vorher, was neu angelegt und was ergänzt wird; „Vorhandene Angaben überschreiben“ ersetzt auch gefüllte Felder.':
    'Existing companies and people are recognised by name or email and only completed. The preview shows beforehand what is created and what is completed; “Overwrite existing details” also replaces filled fields.',
  'Übersichtlichere Seiten: Events haben nur noch vier Reiter (Übersicht, Ablauf, Geld, Dokumente). Oben auf der Übersicht steht der Stand der Show: Gage, Vertrag, Rechnung, Advancing und Tickets.':
    "Clearer pages: events now have only four tabs (Overview, Schedule, Money, Documents). At the top of the overview is the show's status: fee, contract, invoice, advancing and tickets.",
  'Bands, Firmen, Personen, Clubs und Festivals zeigen ihre Angaben kompakt in einer Karte, dazu kurze Listen der nächsten Shows, offenen Rechnungen und Verknüpfungen. Leere Reiter verschwinden.':
    'Bands, companies, people, clubs and festivals show their details compactly in a card, plus short lists of the next shows, open invoices and links. Empty tabs disappear.',
  'Seltene Aktionen (Duplizieren, Zusammenführen, Löschen) liegen im „…“-Menü oben rechts.':
    'Rare actions (duplicate, merge, delete) are in the “…” menu at the top right.',
  'Das Menü ist neu geordnet: Planung, Finanzen, Kontakte, Kommunikation, Verwaltung. Alt+1 bis Alt+0 führen zu Dashboard, Kalender, Events, Touren, Rechnungen, Bands, Personen, Firmen, Clubs und E-Mail.':
    'The menu has been reordered: Planning, Finance, Contacts, Communication, Administration. Alt+1 to Alt+0 lead to Dashboard, Calendar, Events, Tours, Invoices, Bands, People, Companies, Clubs and Email.',
  'Karte: „Alle Kreise hervorheben“ füllt jeden Gebietsschutz halb durchsichtig, Überlappungen werden dunkler.':
    'Map: “Highlight all circles” fills every radius clause semi-transparently; overlaps get darker.',
  'Tipps erklären an vielen Stellen, was eine Funktion macht. Weggeklickte Tipps holt Einstellungen › Allgemein zurück.':
    'Tips explain in many places what a feature does. Settings › General brings back dismissed tips.',
  'Kontoauszüge (Menü Finanzen): CAMT- oder CSV-Kontoauszug deiner Bank importieren. Zahlungseingänge werden Rechnungen zugeordnet, Abbuchungen Belegen – sichere Treffer mit einem Klick, der Rest von Hand. Teilzahlungen gehen auch.':
    "Bank statements (Finance menu): import your bank's CAMT or CSV statement. Incoming payments are matched to invoices, debits to receipts – sure matches in one click, the rest by hand. Partial payments work too.",
  'Bezahlt oder offen: Voll bezahlte Rechnungen wechseln von selbst auf „bezahlt“, teilweise bezahlte Rechnungen und Belege zeigen, wie viel schon da ist. Die Tourabrechnung zeigt, ob die Band ihre Rechnung bezahlt hat.':
    'Paid or open: invoices paid in full switch to “paid” by themselves; partly paid invoices and receipts show how much has come in. The tour settlement shows whether the band has paid its invoice.',
  'Die Rechnungsliste zeigt jetzt wie die Belege, ob eine Rechnung schon an DATEV übergeben wurde.':
    'Like receipts, the invoice list now shows whether an invoice has been handed over to DATEV.',
  'Aufgeräumtes Menü: „Eigene Events“ und „Releases“ erscheinen erst, wenn es dort etwas gibt. Ein eigenes Event und ein Release legst du jederzeit über „+ Neu“ an.':
    'Tidier menu: “Eigene Events” and “Releases” only appear once they hold something. Create an own event or a release any time from “+ Neu”.',
  'Eigene Events im Alltag: Fällige Pflichten (z. B. GEMA/AKM-Anmeldung) stehen eine Woche vorher auf dem Dashboard, und die Suche (Ctrl+K) findet eigene Events.':
    'Own events day to day: duties coming due (e.g. GEMA/AKM registration) show on the dashboard a week ahead, and search (Ctrl+K) finds own events.',
  'Zusammenführen: Telefon, Handy und Website wählst du einzeln – so bleibt z. B. die Handynummer des einen Eintrags im anderen erhalten. Die Vorschau zeigt, welche Nummern und E-Mails übernommen werden.':
    'Merging: phone, mobile and website are chosen one by one – so, e.g., one record’s mobile number stays in the other. The preview shows which numbers and e-mails carry over.',
  'Eigene Events (über „+ Neu“ › Eigenes Event): ein Festival oder Konzert selbst veranstalten – Timetable mit Bühnen, Acts mit Advancing-Checkliste aus Veranstaltersicht, Pässe & Gästeliste, Helferschichten, Ticketmeldungen und Budget mit Plan und Ist.':
    'Own events (via “+ Neu” › Eigenes Event): promote a festival or concert yourselves – timetable with stages, acts with a promoter’s advancing checklist, passes & guest list, helper shifts, ticket sales reports and a budget with plan and actual.',
  'Pflichten eines eigenen Events mit Fristen je Land: in Deutschland GEMA, KSK und § 50a, in Österreich AKM und § 99 EStG. Die Abzugsteuer für Acts aus dem Ausland wird je Act ausgerechnet.':
    'Duties of an own event with deadlines per country: GEMA, KSK and § 50a in Germany, AKM and § 99 EStG in Austria. The withholding tax for acts from abroad is worked out per act.',
  'Eigene Firma: Rechtsform (z. B. GmbH, e. V., Einzelunternehmen), Vertretungsberechtigte und Kleinunternehmerregelung lassen sich einstellen – Rechnungsfuß und Steuerhinweis passen sich an, auch für Österreich (UID, Firmenbuch, ZVR).':
    'Your company: legal form (e.g. GmbH, registered association, sole trader), authorised representatives and the small business rule can be set – the invoice footer and tax note adapt, Austria included (UID, company register, ZVR).',
  'Belege vom iPhone: HEIC-Fotos werden jetzt angenommen, und große Handyfotos werden vor dem Speichern verkleinert – so bleiben die PDFs für DATEV klein.':
    'Receipts from an iPhone: HEIC photos are now accepted, and large phone photos are shrunk before saving – so the PDFs for DATEV stay small.',
  'PDF-Dokumente: Mit „Seiten bearbeiten“ drehst du schiefe Seiten oder nimmst leere heraus (die alte Datei kommt in den Papierkorb). „PDFs zusammenfügen“ macht aus mehreren PDFs eines Eintrags eines, z. B. Vertrag und Rider für den Veranstalter.':
    'PDF documents: “Edit pages” turns crooked pages or takes out blank ones (the old file goes to the trash). “Merge PDFs” makes one PDF from several of an entry, e.g. contract and rider for the promoter.',
  'Auslandspapiere: Eine bestätigte Show im Ausland erinnert sechs Wochen vorher an A1, Visum und Carnet. Auf der Tour-Seite hakst du die Papiere einmal für die ganze Tour ab statt bei jeder Show.':
    'Papers abroad: a confirmed show abroad reminds you of A1, visa and carnet six weeks ahead. On the tour page you tick the papers once for the whole tour instead of show by show.',
  'Wetter: Etwa neun Tage vor einer Show zeigt die Übersicht des Events die Vorhersage für den Showtag (Daten: Deutscher Wetterdienst).':
    'Weather: about nine days before a show, the event overview shows the forecast for the show day (data: Deutscher Wetterdienst).',
  'Rechnung aus dem Event: „Rechnung erstellen“ im Geld-Tab bietet Gage, jede Vorkasse und die Abrechnung mit Betrag an. Ist die Vorkasse-Rechnung bezahlt, gilt auch die Vorkasse als bezahlt.':
    "Invoice from the event: “Create invoice” in the Money tab offers the fee, each deposit and the settlement with its amount. Once the deposit's invoice is paid, the deposit counts as paid too.",
  'Ergebnis nach Kosten: Show und Tour zeigen, was nach Provisionen, Reisen und Belegen übrig bleibt. Belege und Reisen ordnest du über „Kosten für“ zu.':
    'Result after costs: show and tour say what is left after commissions, trips and receipts. Assign receipts and trips with “Cost of”.',
  'Tagesblatt (im Event unter „…“): Ablauf, Adressen, Hotel, Kontakte und Wetter zum Drucken, als PDF oder per Mail an die Band, auf Deutsch oder Englisch.':
    'Day sheet (in the event under “…”): schedule, addresses, hotel, contacts and weather to print, save as PDF or email to the band, in German or English.',
  'Zahlungsverhalten: Bei der Firma, im Event und beim Anlegen eines Events steht, wie pünktlich sie zahlt, z. B. „zahlt im Schnitt 18 Tage zu spät“.':
    'Payment behaviour: the company, the event and the new-event dialog say how punctually a company pays, e.g. “pays 18 days late on average”.',
  'KSK-Jahresliste (in der Auswertung): Honorare eines Jahres für die Meldung bis 31. März, mit CSV-Export. Das Honorar trägst du beim Beleg ein, Acts eigener Events kommen von selbst dazu.':
    "KSK list (in the report): a year's fees for the report due 31 March, with CSV export. Enter the fee on the receipt; acts of your own events are added by themselves.",
  'Kontoauszüge korrigiert: Eine Buchung konnte doppelt zugeordnet werden. Bitte sieh deine bisherigen Zuordnungen einmal durch.':
    'Bank statements corrected: a booking could be assigned twice. Please look through your assignments once.',
  'Auswertung „Einnahmen & Ausgaben“: Wofür gibst du Geld aus, was bleibt übrig, und wie war es im Vorjahr? Mit Filtern für Zeitraum, Band, Kunde und mehr, Hinweisen, Budgets, Ausblick und CSV-Export.':
    'Report “Income & expenses”: what you spend money on, what is left, and how it was last year. With filters for period, band, customer and more, hints, budgets, an outlook and CSV export.',
  'Belege bekommen ein „Wofür“ (z. B. Reise & Hotel, Technik, Marketing). Für neue Belege schlägt Bookingium das vom letzten Beleg desselben Lieferanten vor, bei alten trägst du es direkt in der Belegliste ein.':
    "Receipts say what they were for (e.g. travel & hotel, equipment, marketing). For new ones Bookingium suggests what the supplier's last receipt had; for old ones, set it right in the list of receipts.",
  'Zeitplan: Events, Releases, Marketing und die Pflichten eigener Events zeigen auf einer Zeitleiste, was wann erledigt sein muss. Eigene Punkte trägst du bei Events und Releases mit „+ Punkt“ ein, und der Zeitplan lässt sich einklappen.':
    'Schedule: events, releases, marketing and the duties of your own events show on a time line what has to be done by when. On events and releases, add items of your own with “+ Item”; the schedule can be folded.',
  'Neuer Kalender: Monat und Woche mit Kalenderwochen, Einträge stehen direkt im Tag. Dazu kommen Fristen (Advancing, Vorkasse, Optionen) sowie Releases und Marketing, alles über „Alle Kalender“ filterbar.':
    'New calendar: month and week with week numbers, entries right on their day. Deadlines (advancing, advance payments, options) and releases and marketing are new in it; filter them under “All calendars”.'
}
