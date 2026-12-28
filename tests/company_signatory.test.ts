// Who signs for the company: contracts carry the signature stored with that person.
import 'reflect-metadata'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { container } from 'tsyringe'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { CompanyService } from '../src/main/services/CompanyService'
import { PersonService } from '../src/main/services/PersonService'
import { RelationService } from '../src/main/services/RelationService'
import { SignatureService } from '../src/main/services/SignatureService'
import { accessRouter } from '../src/main/api/routers/access.router'
import { mergeRouter } from '../src/main/api/routers/merge.router'
import { relationRouter } from '../src/main/api/routers/relation.router'
import { personRouter } from '../src/main/api/routers/person.router'
import { loadCompanyParty } from '../src/main/repositories/contractParties'
import { setStorageBasePath } from '../src/main/utils/fileStorage'
import { setupTestDb } from './helpers/setup'

setupTestDb()

let storage: string
beforeAll(() => {
  storage = mkdtempSync(join(tmpdir(), 'bookingum-signatory-'))
  mkdirSync(join(storage, 'logos'))
  setStorageBasePath(storage)
})
afterAll(() => {
  setStorageBasePath(null)
  rmSync(storage, { recursive: true, force: true })
})

const image = (name: string): string => {
  const path = join('logos', name)
  writeFileSync(join(storage, path), name)
  return path
}

describe('signatory of the company', () => {
  const companies = container.resolve(CompanyService)
  const persons = container.resolve(PersonService)
  const relations = container.resolve(RelationService)
  const signatures = container.resolve(SignatureService)

  const printed = async (id: number) => (await loadCompanyParty(id))?.party.signaturePath
  const stored = async (id: number) => (await persons.getPersonById(id))?.signature_path

  let company: number
  let director: number
  let companyImage: string

  beforeEach(async () => {
    companyImage = image('company.png')
    company = (
      await companies.createCompany({
        name: 'Agentur GmbH',
        isDefaultForInvoicing: true,
        signaturePath: companyImage
      } as Parameters<typeof companies.createCompany>[0])
    ).id
    director = (
      await persons.createPerson({
        firstName: 'Erika',
        lastName: 'Beispiel',
        birthday: null,
        notes: null
      })
    ).id
  })

  it('prints the company image until someone is chosen, then only theirs', async () => {
    expect(await printed(company)).toBe(companyImage)
    await companies.updateCompany({ id: company, signatoryPersonId: director })
    expect(await printed(company)).toBe('')
    // a partial update keeps the signatory
    await companies.updateCompany({ id: company, name: 'Agentur AG' })
    expect((await companies.getCompanyById(company))?.signatory_person_id).toBe(director)
  })

  it('hands the company image over to the person and keeps the file', async () => {
    await companies.updateCompany({
      id: company,
      signaturePath: '',
      signatoryPersonId: director,
      signatorySignaturePath: companyImage
    })
    expect(await stored(director)).toBe(companyImage)
    expect(await printed(company)).toBe(companyImage)
    expect(existsSync(join(storage, companyImage))).toBe(true)

    // a new image replaces the old file
    const next = image('next.png')
    await companies.updateCompany({
      id: company,
      signatoryPersonId: director,
      signatorySignaturePath: next
    })
    expect(await printed(company)).toBe(next)
    expect(existsSync(join(storage, companyImage))).toBe(false)
  })

  it('changes a person’s signature through the main company only', async () => {
    const other = await companies.createCompany({
      name: 'Andere AG',
      isDefaultForInvoicing: false
    } as Parameters<typeof companies.createCompany>[0])
    await companies.updateCompany({
      id: other.id,
      signatoryPersonId: director,
      signatorySignaturePath: image('foreign.png')
    })
    expect(await stored(director)).toBe('')
  })

  it('no longer signs after leaving the company or being deleted', async () => {
    const member = await relations.addCompanyMember({
      companyId: company,
      personId: director,
      role: 'Geschäftsführer',
      notes: ''
    })
    await companies.updateCompany({ id: company, signatoryPersonId: director })
    await relations.removeCompanyMember(member.id)
    expect((await companies.getCompanyById(company))?.signatory_person_id).toBeNull()

    await companies.updateCompany({ id: company, signatoryPersonId: director })
    await persons.deletePerson(director)
    expect((await companies.getCompanyById(company))?.signatory_person_id).toBeNull()
  })

  describe('in staff access', () => {
    const access = accessRouter.createCaller({})
    const person = personRouter.createCaller({})
    let employee: number
    let directorImage: string
    let employeeImage: string

    beforeEach(async () => {
      directorImage = image('director.png')
      employeeImage = image('employee.png')
      await companies.updateCompany({
        id: company,
        signatoryPersonId: director,
        signatorySignaturePath: directorImage
      })
      const data = { firstName: 'Max', lastName: 'Muster', birthday: null, notes: null }
      employee = (await persons.createPerson(data)).id
      await persons.updatePerson({ ...data, id: employee, signaturePath: employeeImage })
      await access.enable({ pin: null })
    })
    afterEach(async () => {
      await access.unlock({ pin: '' })
      await access.setStaffMaySign(false)
      await access.setOwnSignature(null)
      await access.disable()
    })

    it('signs with the employee’s own signature, never the management’s', async () => {
      expect(await printed(company)).toBe('')
      expect(signatures.ofPerson(director)).toBe('')
      await expect(access.setOwnSignature(director)).rejects.toMatchObject({ code: 'FORBIDDEN' })
      expect(await access.setOwnSignature(employee)).toMatchObject({
        ownHasImage: true,
        companyAvailable: false
      })
      expect(await printed(company)).toBe(employeeImage)
      expect(signatures.ofPerson(employee)).toBe(employeeImage)
      // unlocked, it is the company's computer again
      await access.unlock({ pin: '' })
      expect(await printed(company)).toBe(directorImage)
    })

    it('uses the management’s signature once an admin allows it', async () => {
      await expect(access.setStaffMaySign(true)).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await access.unlock({ pin: '' })
      await access.setStaffMaySign(true)
      await access.lock()
      expect(await printed(company)).toBe(directorImage)
      expect(signatures.ofPerson(director)).toBe(directorImage)
      // their own, when they name themselves
      await access.setOwnSignature(employee)
      expect(await printed(company)).toBe(employeeImage)
    })

    it('protects every managing director, not an assistant', async () => {
      await access.unlock({ pin: '' })
      const add = (personId: number, role: string) =>
        relations.addCompanyMember({ companyId: company, personId, role, notes: '' })
      const assistant = await add(employee, 'Assistenz der Geschäftsführung')
      await access.lock()
      expect(signatures.ofPerson(employee)).toBe(employeeImage)
      await access.unlock({ pin: '' })
      await relations.removeCompanyMember(assistant.id)
      const member = await add(employee, 'Stellv. Geschäftsführer')
      await access.lock()
      expect(signatures.ofPerson(employee)).toBe('')
      // the role that protects it cannot be taken away here
      await expect(
        relationRouter.createCaller({}).updateCompanyMember({ id: member.id, role: 'Kontakt' })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    })

    it('leaves the management’s image alone, on the person page and in a merge', async () => {
      const data = { id: director, firstName: 'Erika', lastName: 'Beispiel', notes: null }
      await expect(person.update({ ...data, signaturePath: employeeImage })).rejects.toMatchObject({
        code: 'FORBIDDEN'
      })
      await expect(person.update({ ...data, signaturePath: directorImage })).resolves.toBeTruthy()
      await expect(
        mergeRouter
          .createCaller({})
          .merge({ kind: 'person', keepId: employee, dropId: director, take: [] })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    })
  })
})
