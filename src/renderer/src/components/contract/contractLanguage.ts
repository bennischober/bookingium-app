import type { ContractDocument } from '../../../../main/mail/contractEmail'
import type { DocumentLang } from '../print/DocumentLanguageSelect'

// ========================================
// Contract language (DE/EN, picked on the print page, never stored)
// ========================================

// Each contract renders its English text from its own component (ContractDocumentEn.tsx,
// ManagementContractDocumentEn.tsx) when the print page picks English.

/** The words of the contract PDF's file name, in the contract's language */
export const CONTRACT_FILE_NAMES: Record<ContractDocument, Record<DocumentLang, string>> = {
  concert: { de: 'Auftrittsvertrag', en: 'Concert performance agreement' },
  management: { de: 'Managementvertrag', en: 'Management agreement' }
}

/** The words of a publishing or label agreement's PDF name, in the agreement's language */
export const AGREEMENT_FILE_NAMES: Record<'publishing' | 'label', Record<DocumentLang, string>> = {
  publishing: { de: 'Verlagsvertrag', en: 'Publishing contract' },
  label: { de: 'Eckpunktevereinbarung Label', en: 'Label head of agreement' }
}

/** Today as a contract prints it: "28.12.2026" / "28 December 2026" */
export const signingDate = (lang: DocumentLang): string =>
  lang === 'de'
    ? new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
