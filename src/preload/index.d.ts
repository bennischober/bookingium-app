import type { ImportFile } from '../main/api/schemas/import.schema'
import type { EInvoiceCheckDto } from '../main/api/schemas/invoice.schema'
import type { DatevCategory } from '../main/api/schemas/datev.schema'

export interface DocumentAPI {
  /** #254: the stored UI language ('de' or 'en') */
  getLanguage: () => string
  /** #254: stores the UI language and reloads this window */
  setLanguage: (language: 'de' | 'en') => Promise<void>
  /** Local path of a file dropped from the file manager ('' if it has none) */
  getPathForFile: (file: File) => string
  openDocument: (filePath: string) => Promise<{ success: boolean; error?: string }>
  revealDocumentInFolder: (filePath: string) => Promise<{ success: boolean; error?: string }>
  showOpenDialog: () => Promise<{
    canceled: boolean
    filePaths: string[]
    error?: string
  }>
  uploadLogo: (
    companyId: number,
    sourcePath: string,
    fileName: string
  ) => Promise<{ success: boolean; relativePath?: string; error?: string }>
  deleteLogo: (relativePath: string) => Promise<{ success: boolean; error?: string }>
  getLogoPath: (relativePath: string) => Promise<{
    success: boolean
    dataUrl?: string
    error?: string
  }>
  /** The real print output (printToPDF of the current window) as PDF bytes */
  generatePrintPreview: () => Promise<{
    success: boolean
    data?: Uint8Array
    error?: string
  }>
  /**
   * Saves the real print output via a save dialog prefilled with the file
   * name; with an invoice id the e-invoice is embedded when it is complete
   */
  savePrintPdf: (
    defaultFileName: string,
    invoiceId?: number
  ) => Promise<{
    success: boolean
    canceled?: boolean
    filePath?: string
    /** Set for invoices: whether the e-invoice was embedded, or why not */
    eInvoice?: EInvoiceCheckDto
    error?: string
  }>
  openSavedPdf: (filePath: string) => Promise<{ success: boolean; error?: string }>
  /** Saves an invoice's e-invoice (XRechnung) as XML via a save dialog */
  saveEInvoiceXml: (
    invoiceId: number,
    defaultFileName: string
  ) => Promise<{
    success: boolean
    canceled?: boolean
    filePath?: string
    eInvoice?: EInvoiceCheckDto
    error?: string
  }>
  /**
   * "Per E-Mail senden": writes the PDF and opens bookingum's compose window with the
   * filled template on the "Senden von" account (#136); resolves once that window is
   * closed. `kind` reminder/dunning sends a Zahlungserinnerung/Mahnung instead.
   */
  sendInvoiceEmail: (
    invoiceId: number,
    fileName: string,
    lang: 'de' | 'en',
    kind?: 'invoice' | 'reminder' | 'dunning'
  ) => Promise<{
    success: boolean
    /** The mail was sent from the compose window (false: closed without sending) */
    sent?: boolean
    eInvoice?: EInvoiceCheckDto
    error?: string
    /** The error is fixed in Einstellungen › E-Mail (no account, or none that can send) */
    setup?: boolean
  }>
  /**
   * "An DATEV übergeben": mails this window's invoice PDF (with e-invoice) to the issuing
   * company's DATEV Upload Mail address of the chosen category (Rechnungsausgang by default),
   * from the "Senden von" account, without a compose window
   */
  sendInvoiceToDatev: (
    invoiceId: number,
    fileName: string,
    category?: DatevCategory
  ) => Promise<{
    success: boolean
    /** The DATEV address it went to */
    to?: string
    category?: DatevCategory
    messageId?: string
    eInvoice?: EInvoiceCheckDto
    error?: string
    /**
     * Where the error is fixed: true for Einstellungen › E-Mail (no sending account), 'datev'
     * for Einstellungen › Rechnungen (no DATEV address for the issuing company)
     */
    setup?: true | 'datev'
  }>
  /** The same from the invoice list: the print page is rendered in a hidden window */
  sendInvoiceToDatevInBackground: (
    invoiceId: number,
    category?: DatevCategory
  ) => Promise<{
    success: boolean
    /** The DATEV address it went to */
    to?: string
    category?: DatevCategory
    messageId?: string
    eInvoice?: EInvoiceCheckDto
    error?: string
    /**
     * Where the error is fixed: true for Einstellungen › E-Mail (no sending account), 'datev'
     * for Einstellungen › Rechnungen (no DATEV address for the issuing company)
     */
    setup?: true | 'datev'
  }>
  /**
   * #120: email a concert contract (by its deal memo id) or a management contract (by its
   * id) as the PDF of this window, from the "Vertrag" template
   */
  /** The day sheet of an event, the PDF of this window, to the band members */
  sendDaysheetEmail: (
    eventId: number,
    fileName: string,
    lang: 'de' | 'en'
  ) => Promise<{ success: boolean; sent?: boolean; error?: string; setup?: boolean }>
  /** #235: the advancing mail of a show; a sent mail marks it "angeschrieben" */
  sendAdvancingEmail: (eventId: number) => Promise<{
    success: boolean
    sent?: boolean
    error?: string
    setup?: boolean
  }>
  sendContractEmail: (
    contract: 'concert' | 'management',
    id: number,
    fileName: string,
    lang: 'de' | 'en'
  ) => Promise<{
    success: boolean
    sent?: boolean
    error?: string
    setup?: boolean
  }>
  /** Copy a mail's link address; the main process holds the clipboard and re-checks the scheme */
  copyMailLink: (url: string) => Promise<{ success: boolean; error?: string }>
  /** Opens a mail of the built-in mail client in its own window (or focuses that window) */
  openMailWindow: (accountId: string, messageId: number) => Promise<void>
  /** #307: hand an open editor (its ComposeState) to a window of its own */
  popOutCompose: (accountId: string, state: unknown) => Promise<void>
  /** #307: the editor this window was opened for, once; null after that */
  takeCompose: (token: string) => Promise<unknown>
  /** The draft is stored; close the window main was holding open */
  closeMailWindow: () => void
  /** Open dialog for a CSV/Excel file (skipped for a dropped path); returns its rows */
  pickImportFile: (droppedPath?: string) => Promise<{
    success: boolean
    canceled?: boolean
    file?: ImportFile
    error?: string
  }>
  /** #222: open dialog for a received e-invoice (PDF or XML); its path, null if canceled */
  pickEInvoiceFile: () => Promise<string | null>
  /** #289: a label copy (.xlsx or .pdf); null when cancelled */
  pickLabelCopyFile: () => Promise<string | null>
  /** #228: open dialog for a promoter settlement (.xlsx); its path, null if canceled */
  pickSettlementFile: () => Promise<string | null>
  /** #225: open dialog for receipts (PDF, XML, JPG, PNG), several at once; [] if canceled */
  pickReceiptFiles: () => Promise<string[]>
  /** Open dialog for a bank statement (CAMT .xml/.zip or CSV); its path, null if canceled */
  pickBankStatementFile: () => Promise<string | null>
  /** Show-Ordner: the folder of a show, or single files of it ([] when cancelled) */
  pickShowFolder: (mode: 'folder' | 'files') => Promise<string[]>
  /** An error nothing caught, for the local error log (main scrubs it) */
  reportError: (report: { message: string; stack?: string }) => void
  /** New mail while the main window has focus: the popup's text (count and account only) */
  onNewMail: (
    callback: (notice: { title: string; body: string; accountId: string }) => void
  ) => () => void
  /**
   * The tray or a new-mail notification asks for the mail page, a notification with its
   * account; returns the unsubscribe
   */
  onOpenMailPage: (callback: (accountId?: string) => void) => () => void
  /**
   * #142: a reminder while the main window has focus: the popup's text (counts only); #71: `day`
   * for an appointment's, the calendar opens on it
   */
  onReminder: (
    callback: (notice: { title: string; body: string; day?: string }) => void
  ) => () => void
  /** #142: a click on a reminder notification asks for the dashboard; returns the unsubscribe */
  onOpenDashboard: (callback: () => void) => () => void
  /** #71: a click on an appointment's reminder asks for its day (YYYY-MM-DD) in the calendar */
  onOpenCalendar: (callback: (day: string) => void) => () => void
  /** #49: a newer version is downloaded and waits to be installed; returns the unsubscribe */
  onUpdateReady: (callback: (update: { version: string | null }) => void) => () => void
  /** Sync: another computer's changes arrived; returns the unsubscribe */
  onDataChanged: (callback: () => void) => () => void
}

declare global {
  interface Window {
    api: DocumentAPI
  }
}
