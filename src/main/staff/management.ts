// Whose signature commits the company: the chosen signatory and the managing directors of the
// main company. Staff may not use it unless allowed (SignatureService, policy.ts).
import type { Sqlite } from '../sync/store'

// The role of a contact is free text; "Assistenz der Geschäftsführung" is no managing director
const MANAGEMENT_ROLE =
  /gesch(ä|ae)ftsf(ü|ue)hrer|\bvorst(and|ändin|andsmitglied)\b|\binhaber(in)?\b|managing director|\bceo\b/i

export function managementPersonIds(sqlite: Sqlite): Set<number> {
  const signatories = sqlite
    .prepare(
      'SELECT signatory_person_id AS id FROM company WHERE is_default_for_invoicing = 1 AND signatory_person_id IS NOT NULL'
    )
    .all() as Array<{ id: number }>
  const members = sqlite
    .prepare(
      'SELECT m.person_id AS id, m.role FROM company_member m JOIN company c ON c.id = m.company_id WHERE c.is_default_for_invoicing = 1'
    )
    .all() as Array<{ id: number; role: string | null }>
  return new Set([
    ...signatories.map((row) => row.id),
    ...members.filter((row) => MANAGEMENT_ROLE.test(row.role ?? '')).map((row) => row.id)
  ])
}
