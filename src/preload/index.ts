import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { exposeElectronTRPC } from 'electron-trpc/main'

// Custom APIs for renderer
const api = {
  /** #254: the UI language, read synchronously before the renderer's first module runs */
  getLanguage: (): string => ipcRenderer.sendSync('i18n:getLanguage'),

  /** #254: stores the UI language and reloads this window */
  setLanguage: (language: 'de' | 'en'): Promise<void> =>
    ipcRenderer.invoke('i18n:setLanguage', language),

  // Local path of a dropped file (File.path no longer exists since Electron 32)
  getPathForFile: (file: File) => webUtils.getPathForFile(file),

  openDocument: (filePath: string) => ipcRenderer.invoke('document:open', { filePath }),

  revealDocumentInFolder: (filePath: string) =>
    ipcRenderer.invoke('document:revealInFolder', { filePath }),

  showOpenDialog: () => ipcRenderer.invoke('dialog:showOpenDialog'),

  uploadLogo: (companyId: number, sourcePath: string, fileName: string) =>
    ipcRenderer.invoke('logo:upload', { companyId, sourcePath, fileName }),

  deleteLogo: (relativePath: string) => ipcRenderer.invoke('logo:delete', { relativePath }),

  getLogoPath: (relativePath: string) => ipcRenderer.invoke('logo:getDataUrl', { relativePath }),

  generatePrintPreview: () => ipcRenderer.invoke('print:previewPdf'),

  savePrintPdf: (defaultFileName: string, invoiceId?: number) =>
    ipcRenderer.invoke('print:savePdf', { defaultFileName, invoiceId }),

  openSavedPdf: (filePath: string) => ipcRenderer.invoke('print:openPdf', { filePath }),

  saveEInvoiceXml: (invoiceId: number, defaultFileName: string) =>
    ipcRenderer.invoke('einvoice:saveXml', { invoiceId, defaultFileName }),

  sendInvoiceEmail: (
    invoiceId: number,
    fileName: string,
    lang: 'de' | 'en',
    kind: 'invoice' | 'reminder' | 'dunning' = 'invoice'
  ) => ipcRenderer.invoke('invoice:email', { invoiceId, fileName, lang, kind }),

  sendInvoiceToDatev: (
    invoiceId: number,
    fileName: string,
    category: 'outgoing' | 'incoming' | 'cash' | 'other' | 'credit_card' = 'outgoing'
  ) => ipcRenderer.invoke('invoice:datev', { invoiceId, fileName, category }),

  sendInvoiceToDatevInBackground: (
    invoiceId: number,
    category: 'outgoing' | 'incoming' | 'cash' | 'other' | 'credit_card' = 'outgoing'
  ) => ipcRenderer.invoke('invoice:datevInBackground', { invoiceId, category }),

  sendContractEmail: (
    contract: 'concert' | 'management',
    id: number,
    fileName: string,
    lang: 'de' | 'en'
  ) => ipcRenderer.invoke('contract:email', { contract, id, fileName, lang }),

  /** The day sheet's PDF to the band members, in the compose window */
  sendDaysheetEmail: (eventId: number, fileName: string, lang: 'de' | 'en') =>
    ipcRenderer.invoke('daysheet:email', { eventId, fileName, lang }),
  /** #235: the advancing mail of a show in the compose window */
  sendAdvancingEmail: (eventId: number) => ipcRenderer.invoke('advancing:email', { eventId }),

  /** Copy a mail's link address; the main process holds the clipboard and re-checks the scheme */
  copyMailLink: (url: string): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke('mail:copyLink', { url }),

  openMailWindow: (accountId: string, messageId: number) =>
    ipcRenderer.invoke('mail:openWindow', { accountId, messageId }),

  /** #307: hand an open editor to a window of its own */
  popOutCompose: (accountId: string, state: unknown) =>
    ipcRenderer.invoke('mail:popOutCompose', { accountId, state }),

  /** #307: the editor this window was opened for (once) */
  takeCompose: (token: string) => ipcRenderer.invoke('mail:takeCompose', { token }),

  /** The draft is stored; close the window main was holding open */
  closeMailWindow: () => ipcRenderer.send('mail:closeWindow'),

  pickImportFile: (droppedPath?: string) => ipcRenderer.invoke('import:pickFile', droppedPath),
  pickEInvoiceFile: () => ipcRenderer.invoke('einvoice:pickFile'),
  pickLabelCopyFile: () => ipcRenderer.invoke('release:pickLabelCopy'),
  pickSettlementFile: () => ipcRenderer.invoke('settlement:pickFile'),
  pickReceiptFiles: () => ipcRenderer.invoke('receipt:pickFiles'),
  pickBankStatementFile: () => ipcRenderer.invoke('bankStatement:pickFile'),
  pickShowFolder: (mode: 'folder' | 'files') => ipcRenderer.invoke('showFolder:pick', mode),

  /** An error nothing caught, for the local error log */
  reportError: (report: { message: string; stack?: string }) =>
    ipcRenderer.send('error-log:report', report),

  /** #65: new mail while the main window has focus (count and account only); returns the unsubscribe */
  onNewMail: (callback: (notice: { title: string; body: string; accountId: string }) => void) => {
    const listener = (
      _event: unknown,
      notice: { title: string; body: string; accountId: string }
    ): void => callback(notice)
    ipcRenderer.on('app:newMail', listener)
    return () => {
      ipcRenderer.removeListener('app:newMail', listener)
    }
  },

  /** #65: the tray or a new-mail notification asks for the mail page; returns the unsubscribe */
  onOpenMailPage: (callback: (accountId?: string) => void) => {
    const listener = (_event: unknown, accountId?: string): void =>
      callback(typeof accountId === 'string' && accountId ? accountId : undefined)
    ipcRenderer.on('app:openMailPage', listener)
    return () => {
      ipcRenderer.removeListener('app:openMailPage', listener)
    }
  },

  /**
   * #142: a reminder while the main window has focus (counts only); #71: `day` for an
   * appointment's. Returns the unsubscribe.
   */
  onReminder: (callback: (notice: { title: string; body: string; day?: string }) => void) => {
    const listener = (
      _event: unknown,
      notice: { title: string; body: string; day?: string }
    ): void => callback(notice)
    ipcRenderer.on('app:reminder', listener)
    return () => {
      ipcRenderer.removeListener('app:reminder', listener)
    }
  },

  /** #142: a click on a reminder notification asks for the dashboard; returns the unsubscribe */
  onOpenDashboard: (callback: () => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('app:openDashboard', listener)
    return () => {
      ipcRenderer.removeListener('app:openDashboard', listener)
    }
  },

  /** Sync: another computer's changes arrived; the queries refresh. Returns the unsubscribe */
  onDataChanged: (callback: () => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('app:dataChanged', listener)
    return () => {
      ipcRenderer.removeListener('app:dataChanged', listener)
    }
  },

  /** #49: a newer version is downloaded and waits to be installed; returns the unsubscribe */
  onUpdateReady: (callback: (update: { version: string | null }) => void) => {
    const listener = (_event: unknown, update: { version: string | null }): void => callback(update)
    ipcRenderer.on('app:updateReady', listener)
    return () => {
      ipcRenderer.removeListener('app:updateReady', listener)
    }
  },

  /** #71: a click on an appointment's reminder asks for its day in the calendar */
  onOpenCalendar: (callback: (day: string) => void) => {
    const listener = (_event: unknown, day: string): void => callback(day)
    ipcRenderer.on('app:openCalendar', listener)
    return () => {
      ipcRenderer.removeListener('app:openCalendar', listener)
    }
  }
}

// The window is sandboxed, so this runs before the page with Electron's renderer modules only
exposeElectronTRPC()

// Use `contextBridge` APIs to expose the app API to the renderer only if context isolation is
// enabled, otherwise just add to the DOM global. I11: no `window.electron` - the toolkit's raw
// ipcRenderer (send/invoke on any channel) gave any script in the renderer every channel.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.api = api
}
