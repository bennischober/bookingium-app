import { t } from '../../../main/i18n/translate'
// #253: "Was ist neu" after an update: the highlights of a version, shown once per computer

/** Highlights per minor version ("1.6"); a patch release shows its minor's list */
export const WHATS_NEW: Record<string, string[]> = {
  '1.18': [
    t(
      'Auswertung „Einnahmen & Ausgaben“: Wofür gibst du Geld aus, was bleibt übrig, und wie war es im Vorjahr? Mit Filtern für Zeitraum, Band, Kunde und mehr, Hinweisen, Budgets, Ausblick und CSV-Export.'
    ),
    t(
      'Belege bekommen ein „Wofür“ (z. B. Reise & Hotel, Technik, Marketing). Für neue Belege schlägt Bookingium das vom letzten Beleg desselben Lieferanten vor, bei alten trägst du es direkt in der Belegliste ein.'
    ),
    t(
      'Zeitplan: Events, Releases, Marketing und die Pflichten eigener Events zeigen auf einer Zeitleiste, was wann erledigt sein muss. Eigene Punkte trägst du bei Events und Releases mit „+ Punkt“ ein, und der Zeitplan lässt sich einklappen.'
    ),
    t(
      'Neuer Kalender: Monat und Woche mit Kalenderwochen, Einträge stehen direkt im Tag. Dazu kommen Fristen (Advancing, Vorkasse, Optionen) sowie Releases und Marketing, alles über „Alle Kalender“ filterbar.'
    )
  ],
  '1.17': [
    t(
      'Rechnung aus dem Event: „Rechnung erstellen“ im Geld-Tab bietet Gage, jede Vorkasse und die Abrechnung mit Betrag an. Ist die Vorkasse-Rechnung bezahlt, gilt auch die Vorkasse als bezahlt.'
    ),
    t(
      'Ergebnis nach Kosten: Show und Tour zeigen, was nach Provisionen, Reisen und Belegen übrig bleibt. Belege und Reisen ordnest du über „Kosten für“ zu.'
    ),
    t(
      'Tagesblatt (im Event unter „…“): Ablauf, Adressen, Hotel, Kontakte und Wetter zum Drucken, als PDF oder per Mail an die Band, auf Deutsch oder Englisch.'
    ),
    t(
      'Zahlungsverhalten: Bei der Firma, im Event und beim Anlegen eines Events steht, wie pünktlich sie zahlt, z. B. „zahlt im Schnitt 18 Tage zu spät“.'
    ),
    t(
      'KSK-Jahresliste (in der Auswertung): Honorare eines Jahres für die Meldung bis 31. März, mit CSV-Export. Das Honorar trägst du beim Beleg ein, Acts eigener Events kommen von selbst dazu.'
    ),
    t(
      'Kontoauszüge korrigiert: Eine Buchung konnte doppelt zugeordnet werden. Bitte sieh deine bisherigen Zuordnungen einmal durch.'
    )
  ],
  '1.16': [
    t(
      'Belege vom iPhone: HEIC-Fotos werden jetzt angenommen, und große Handyfotos werden vor dem Speichern verkleinert – so bleiben die PDFs für DATEV klein.'
    ),
    t(
      'PDF-Dokumente: Mit „Seiten bearbeiten“ drehst du schiefe Seiten oder nimmst leere heraus (die alte Datei kommt in den Papierkorb). „PDFs zusammenfügen“ macht aus mehreren PDFs eines Eintrags eines, z. B. Vertrag und Rider für den Veranstalter.'
    ),
    t(
      'Auslandspapiere: Eine bestätigte Show im Ausland erinnert sechs Wochen vorher an A1, Visum und Carnet. Auf der Tour-Seite hakst du die Papiere einmal für die ganze Tour ab statt bei jeder Show.'
    ),
    t(
      'Wetter: Etwa neun Tage vor einer Show zeigt die Übersicht des Events die Vorhersage für den Showtag (Daten: Deutscher Wetterdienst).'
    )
  ],
  '1.15': [
    t(
      'Kontoauszüge (Menü Finanzen): CAMT- oder CSV-Kontoauszug deiner Bank importieren. Zahlungseingänge werden Rechnungen zugeordnet, Abbuchungen Belegen – sichere Treffer mit einem Klick, der Rest von Hand. Teilzahlungen gehen auch.'
    ),
    t(
      'Bezahlt oder offen: Voll bezahlte Rechnungen wechseln von selbst auf „bezahlt“, teilweise bezahlte Rechnungen und Belege zeigen, wie viel schon da ist. Die Tourabrechnung zeigt, ob die Band ihre Rechnung bezahlt hat.'
    ),
    t(
      'Die Rechnungsliste zeigt jetzt wie die Belege, ob eine Rechnung schon an DATEV übergeben wurde.'
    )
  ],
  '1.14': [
    t(
      'Eigene Events (über „+ Neu“ › Eigenes Event): ein Festival oder Konzert selbst veranstalten – Timetable mit Bühnen, Acts mit Advancing-Checkliste aus Veranstaltersicht, Pässe & Gästeliste, Helferschichten, Ticketmeldungen und Budget mit Plan und Ist.'
    ),
    t(
      'Pflichten eines eigenen Events mit Fristen je Land: in Deutschland GEMA, KSK und § 50a, in Österreich AKM und § 99 EStG. Die Abzugsteuer für Acts aus dem Ausland wird je Act ausgerechnet.'
    ),
    t(
      'Eigene Firma: Rechtsform (z. B. GmbH, e. V., Einzelunternehmen), Vertretungsberechtigte und Kleinunternehmerregelung lassen sich einstellen – Rechnungsfuß und Steuerhinweis passen sich an, auch für Österreich (UID, Firmenbuch, ZVR).'
    ),
    t(
      'Aufgeräumtes Menü: „Eigene Events“ und „Releases“ erscheinen erst, wenn es dort etwas gibt. Ein eigenes Event und ein Release legst du jederzeit über „+ Neu“ an.'
    ),
    t(
      'Eigene Events im Alltag: Fällige Pflichten (z. B. GEMA/AKM-Anmeldung) stehen eine Woche vorher auf dem Dashboard, und die Suche (Ctrl+K) findet eigene Events.'
    ),
    t(
      'Zusammenführen: Telefon, Handy und Website wählst du einzeln – so bleibt z. B. die Handynummer des einen Eintrags im anderen erhalten. Die Vorschau zeigt, welche Nummern und E-Mails übernommen werden.'
    )
  ],
  '1.13': [
    t(
      'Optionen: Ein ausstehendes Event bekommt „Option bis“ und einen Rang (1. Option, 2. Option). Drei Tage vor Ablauf erinnert „Offene Punkte“ daran. Liegt an dem Tag schon eine Show oder ein Sperrtermin der Band, warnt Bookingium beim Anlegen.'
    ),
    t(
      'Belegungsplan (Menü Planung): alle Bands eines Monats mit Shows, Optionen, Agenturbuchungen und Sperrterminen. Doppelt belegte Tage sind rot umrandet, ein Klick auf einen freien Tag legt dort ein Event an.'
    ),
    t(
      'Angebot: Für ein ausstehendes Event druckt „Angebot“ die Konditionen mit Gültigkeit (bis zum Optionsdatum, sonst 14 Tage), auf Deutsch oder Englisch.'
    ),
    t(
      'Mahnungen werden nummeriert (1. Mahnung, 2. Mahnung …) und nennen auf Wunsch Mahngebühr und Verzugszinsen – einzustellen unter Einstellungen › Rechnungen.'
    ),
    t(
      'Auswertung (Menü Finanzen): Shows, Gagen, Abgerechnetes und Offenes eines Jahres, je Band und Monat. Bands im Ausland zeigen im Geld-Tab die Abzugsteuer nach § 50a EStG.'
    ),
    t(
      'Serientermine aus einer Einladung lassen sich für ein Jahr übernehmen. Das Dashboard zeigt seine Zahlen groß, ein Klick führt zur gefilterten Liste; in schmalen Fenstern klappt das Menü auf Symbole ein.'
    )
  ],
  '1.12': [
    t(
      'Marketing-Atlas: Der Import erkennt Kontakte zuerst an der E-Mail, zeigt vorher, was neu, geändert, weggefallen oder umbenannt ist, und lässt sich einmal rückgängig machen. Gibt es einen Namen mehrfach, wählt man den passenden Eintrag selbst.'
    ),
    t(
      'Atlas-Liste mit Filtern (Priorität, Land, Qualität, Kontakt, Maßnahme), Sortierung, Mehrfachauswahl für den Status, CSV-Export und einer Karte. „Nachfassen“ markiert Anfragen, die seit 14 Tagen offen sind. Im Marketing-Tab steht jetzt „Maßnahmen“ vorn.'
    ),
    t(
      'Dashboard › Offene Punkte: „Auswählen“ markiert mehrere oder alle Punkte auf einmal als extern erledigt, mit „Rückgängig“. Auf der Seite des Events lässt sich jeder Haken wieder entfernen, z. B. wenn doch noch eine Abrechnung kommt.'
    )
  ],
  '1.11': [
    t(
      'Releases (Menü Planung): die Labelcopy jedes Releases an einem Ort – Produkte mit UPC/EAN und Katalognummer, Tracks mit ISRC und Dauer, Credits und die Urheber mit ihren Anteilen. Jede Band hat dazu einen Tab „Releases“.'
    ),
    t(
      'Labelcopy einlesen: Excel-Vorlagen von Labels und der PDF-Report von OpenPlay werden gelesen. Eine Vorschau zeigt, was neu ist und was abweicht; das passende Release wird über UPC, Katalognummer oder ISRC gefunden und die Datei am Release abgelegt.'
    ),
    t(
      'Das Budget aus der Labelcopy wird auf Wunsch zu Marketing-Maßnahmen des Releases – mit „Zahlt: Label“. Die Kosten im Marketing-Tab zeigen eigene Ausgaben und extern Bezahltes jetzt getrennt.'
    )
  ],
  '1.10': [
    t(
      'Abonnierte Kalender: Einstellungen › Kalender nimmt die ICS- oder webcal-Adresse eines Google-, iCloud- oder Outlook-Kalenders. Seine Termine erscheinen im Bookingium-Kalender, nur zum Ansehen, mit eigener Farbe und auch als Serie.'
    ),
    t(
      'Bookingium in Outlook, Google oder Apple abonnieren: Die Kalender-Datei in einem OneDrive- oder Dropbox-Ordner teilen und den Link einfügen – Bookingium macht daraus die Abo-Adresse und prüft, ob die Datei darüber erreichbar und aktuell ist.'
    )
  ],
  '1.9': [
    t(
      'Mitarbeiterzugang: Einstellungen › Allgemein sperrt auf einem Computer die firmeninternen Bereiche (DATEV, eigene Firma und Rechnungseinstellungen, Import von Listen, Sicherung, Abgleich-Einrichtung), auf Wunsch mit PIN zum Entsperren.'
    ),
    t(
      'Mitarbeiter: Einstellungen › Daten › Mitarbeiter gibt jedem Mitarbeiter einen eigenen Abgleich-Ordner mit nur freigegebenen Daten – alle Kontakte, die Events freigegebener Bands und was einzeln freigegeben ist. Rechnungen legt er nur als Entwurf an.'
    ),
    t(
      '„Mitarbeiter“ an Band, Event, Rechnung, Managementvertrag, Abrechnung und Dokument: pro Mitarbeiter freigeben oder als intern markieren. Managementverträge, Rechnungen und Abrechnungen bleiben intern, bis sie freigegeben werden.'
    ),
    t(
      'Booking-Archiv einlesen (Import-Menü): alte Booking-Ordner einer Band auf einmal. Events, Festivals und Firmen werden gefunden oder angelegt, bestehende nur in leeren Feldern ergänzt; wahlweise werden Verträge und Rechnungen abgelegt.'
    ),
    t(
      'Show-Ordner und Vertrag lesen auch eigene Rechnungen (Rechnungsempfänger mit USt-IdNr. wird Rechnungsfirma), Word- und Pages-Dateien sowie KSK- und Steuernummer. Pässe, Tickets und Visa werden nie abgelegt.'
    ),
    t(
      'Verlags- und Labelverträge je Band (Band › Geld), auf Deutsch und Englisch, nach Mustervorlagen.'
    ),
    t(
      'Der englische Auftrittsvertrag folgt jetzt geprüften englischen Vorlagen (Concert Performance Agreement).'
    )
  ],
  '1.8': [
    t(
      'Vertrag einlesen: Einen Vertrag beim Event hochladen, und Veranstalter (Firma, Adresse, USt-IdNr.), Ansprechpartner mit Telefon und E-Mail sowie die Gage werden zum Übernehmen vorgeschlagen. Neue Firmen und Personen werden angelegt und mit dem Event verbunden.'
    ),
    t(
      'Verträge und Dokumente lassen sich Firmen, Personen, Clubs, Festivals, Bands und Events zuordnen („Zuordnen“ am Dokument). Deren Seiten zeigen sie unter „Verträge & Dokumente“, zusammen mit den Dateien ihrer Events – mit Suche.'
    ),
    t(
      'Touren nachträglich bearbeiten: Auf der Tour-Seite umbenennen und per Häkchen Shows hinzufügen oder herausnehmen, „Neue Tour“ stellt eine Tour aus vorhandenen Shows zusammen.'
    ),
    t(
      'Show-Ordner unterscheidet Club und Festival. Hat das Event noch keinen Club und kein Festival, wird das in den Dateien genannte zugeordnet oder mit Adresse und Kapazität angelegt.'
    ),
    t(
      'Konzertabrechnungen in Fremdwährung (z. B. Pfund): Beträge in der Währung der Abrechnung, die Managementbeteiligung in Euro zum eingetragenen Kurs.'
    ),
    t(
      'Auch die Abrechnung lässt sich als „extern erledigt“ abhaken, mit der Datei des Veranstalters.'
    )
  ],
  '1.7': [
    t(
      'Show-Ordner einlesen: Am Event den Ordner der Agentur (Day-/Infosheet, Club-Infos, Mails, Pläne) hineinziehen. Tagesablauf, Ticketpreis, Kapazität, Hotel und Ansprechpartner werden zum Übernehmen vorgeschlagen, die Dateien beim Event oder Club abgelegt.'
    ),
    t(
      'Dateien lassen sich überall hineinziehen, wo man sie auswählen kann: Importe, Abrechnung, Logo und Unterschrift, Mail-Anhänge und Reisebelege.'
    ),
    t(
      'Englische Oberfläche: Einstellungen › Allgemein › Darstellung schaltet je Computer auf Englisch um. Rechnungen und Verträge lassen sich beim Drucken auf Deutsch oder Englisch ausgeben.'
    ),
    t('Eine gespeicherte Abrechnung trägt die abgerechneten Tickets auch als Verkaufsmeldung ein.'),
    t(
      'Events: neue Spalte „Ort“, vergangene Events heller. Vertrag, Vorkasse, Rechnung, Hotel, Advancing und Ticketmeldung lassen sich als „extern erledigt“ abhaken.'
    ),
    t(
      'Clubs zeigen die Ansprechpartner ihrer Firma; eine gleichnamige Firma lässt sich mit einem Klick verknüpfen. Einstellungen › Daten listet doppelte Einträge zum Zusammenführen.'
    ),
    t(
      'Abgleich: Jeder Computer zeigt „zuletzt gesehen“. Kommt von den anderen lange nichts an, weist ein Hinweis auf OneDrive, Dropbox oder Google Drive hin.'
    )
  ],
  '1.6': [
    t(
      'Übersichtlichere Seiten: Events haben nur noch vier Reiter (Übersicht, Ablauf, Geld, Dokumente). Oben auf der Übersicht steht der Stand der Show: Gage, Vertrag, Rechnung, Advancing und Tickets.'
    ),
    t(
      'Bands, Firmen, Personen, Clubs und Festivals zeigen ihre Angaben kompakt in einer Karte, dazu kurze Listen der nächsten Shows, offenen Rechnungen und Verknüpfungen. Leere Reiter verschwinden.'
    ),
    t('Seltene Aktionen (Duplizieren, Zusammenführen, Löschen) liegen im „…“-Menü oben rechts.'),
    t(
      'Das Menü ist neu geordnet: Planung, Finanzen, Kontakte, Kommunikation, Verwaltung. Alt+1 bis Alt+0 führen zu Dashboard, Kalender, Events, Touren, Rechnungen, Bands, Personen, Firmen, Clubs und E-Mail.'
    ),
    t(
      'Karte: „Alle Kreise hervorheben“ füllt jeden Gebietsschutz halb durchsichtig, Überlappungen werden dunkler.'
    ),
    t(
      'Tipps erklären an vielen Stellen, was eine Funktion macht. Weggeklickte Tipps holt Einstellungen › Allgemein zurück.'
    )
  ]
}

/** "1.6.2" → "1.6" */
export function minorOf(version: string): string {
  return version.split('.').slice(0, 2).join('.')
}

/**
 * The highlights to show after starting `current`: those of its minor version, unless that
 * minor was shown already on this computer
 */
export function whatsNewFor(current: string, lastSeen: string | null): string[] {
  const minor = minorOf(current)
  if (lastSeen !== null && minorOf(lastSeen) === minor) return []
  return WHATS_NEW[minor] ?? []
}
