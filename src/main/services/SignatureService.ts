import { injectable, inject } from 'tsyringe'
import { eq } from 'drizzle-orm'
import { db, getSqlite } from '../db'
import { schema } from '../db/schema'
import { managementPersonIds } from '../staff/management'
import { SettingsRepository } from '../repositories/SettingsRepository'
import { AccessError, AccessService } from './AccessService'
import type { SignatureStatusDto } from '../api/schemas/access.schema'

// Both of this computer only (LOCAL_SETTING_KEYS)
export const OWN_SIGNATURE_KEY = 'ownSignaturePersonId'
export const STAFF_MAY_SIGN_KEY = 'staffMaySignAsCompany'

/**
 * Whose signature goes onto a document. Open computers use the company's signatory. In staff
 * access an employee signs with their own signature; the management's only when allowed: on a
 * shared computer by its setting, on an employee's own computer by the admin, whose staff
 * bridge otherwise never sends it.
 */
@injectable()
export class SignatureService {
  constructor(
    @inject(AccessService) private access: AccessService,
    @inject(SettingsRepository) private settings: SettingsRepository
  ) {}

  private mayUseManagement(): boolean {
    const { locked, staffDevice } = this.access.status()
    return !locked || staffDevice || this.settings.getAll()[STAFF_MAY_SIGN_KEY] === 'true'
  }

  private person(id: number | null) {
    if (id === null) return undefined
    return db.select().from(schema.person).where(eq(schema.person.id, id)).get()
  }

  private ownPersonId(): number | null {
    const id = Number(this.settings.getAll()[OWN_SIGNATURE_KEY] ?? 0)
    return this.person(id) ? id : null
  }

  /** A person's stored signature; '' where it may not be used here */
  ofPerson(id: number): string {
    if (!this.mayUseManagement() && managementPersonIds(getSqlite()).has(id)) return ''
    return this.person(id)?.signature_path ?? ''
  }

  private ofCompany(company: typeof schema.company.$inferSelect): string {
    if (!this.mayUseManagement()) return ''
    // A signatory without an image signs by hand: never someone else's signature in their place
    return company.signatory_person_id
      ? this.ofPerson(company.signatory_person_id)
      : company.signature_path
  }

  /** The signature printed for a company on contracts; only the main company has one */
  onContract(company: typeof schema.company.$inferSelect): string {
    if (!company.is_default_for_invoicing) return ''
    const own = this.access.status().locked ? this.ownPersonId() : null
    return own === null ? this.ofCompany(company) : this.ofPerson(own)
  }

  status(): SignatureStatusDto {
    const company = db
      .select()
      .from(schema.company)
      .where(eq(schema.company.is_default_for_invoicing, true))
      .get()
    const ownPersonId = this.ownPersonId()
    return {
      ownPersonId,
      ownHasImage: ownPersonId !== null && this.ofPerson(ownPersonId) !== '',
      companyAvailable: !!company && this.ofCompany(company) !== '',
      staffMaySign: this.settings.getAll()[STAFF_MAY_SIGN_KEY] === 'true'
    }
  }

  /** Who works on this computer in staff access; null: nobody named */
  setOwnPerson(id: number | null): SignatureStatusDto {
    if (id !== null && !this.mayUseManagement()) this.assertNotManagement(id)
    this.settings.setMany({ [OWN_SIGNATURE_KEY]: JSON.stringify(id) })
    return this.status()
  }

  setStaffMaySign(allowed: boolean): SignatureStatusDto {
    this.access.assertAdmin()
    this.settings.setMany({ [STAFF_MAY_SIGN_KEY]: JSON.stringify(allowed) })
    return this.status()
  }

  /** In staff access the signature and role of the management are not to be touched */
  assertMayChange(personId: number): void {
    if (!this.access.isAdmin()) this.assertNotManagement(personId)
  }

  private assertNotManagement(personId: number): void {
    if (managementPersonIds(getSqlite()).has(personId))
      throw new AccessError(
        'Die Unterschrift der Geschäftsführung ist im Mitarbeiterzugang gesperrt.'
      )
  }
}
