import { eq, like, or, sql } from 'drizzle-orm'
import { listOrder, listPage } from './listQuery'
import { injectable } from 'tsyringe'
import { db } from '../db'
import { schema } from '../db/schema'
import type { CreatePersonInput, UpdatePersonInput } from '../api/schemas/person.schema'
import { PaginationInput } from '../api/schemas/base.schema'
import { saveContactEmails, withContactEmails } from './contactEmails'
import { deleteUnusedCompanions } from './companions'

@injectable()
export class PersonRepository {
  async getAll() {
    const rows = await db
      .select()
      .from(schema.person)
      .leftJoin(schema.address, eq(schema.person.address_id, schema.address.id))
      .leftJoin(schema.contact, eq(schema.person.contact_id, schema.contact.id))
      .orderBy(schema.person.last_name, schema.person.first_name)

    return withContactEmails(
      rows.map((row) => ({
        ...row.person,
        address: row.address,
        contact: row.contact
      }))
    )
  }

  async getAllPaginated(pagination: PaginationInput) {
    const { search } = pagination
    const { page, pageSize, offset } = listPage(pagination)

    // Build where clause for search
    const whereClause = search
      ? or(
          like(schema.person.first_name, `%${search}%`),
          like(schema.person.last_name, `%${search}%`)
        )
      : undefined

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.person)
      .where(whereClause)

    const total = countResult[0]?.count || 0

    // Get paginated data with joins
    const rawItems = await db
      .select()
      .from(schema.person)
      .leftJoin(schema.address, eq(schema.person.address_id, schema.address.id))
      .leftJoin(schema.contact, eq(schema.person.contact_id, schema.contact.id))
      .where(whereClause)
      .orderBy(
        ...listOrder(
          pagination,
          {
            firstName: [schema.person.first_name, schema.person.last_name],
            lastName: [schema.person.last_name, schema.person.first_name],
            contact: [schema.contact.email],
            address: [schema.address.city]
          },
          { key: 'lastName', dir: 'asc' },
          schema.person.id
        )
      )
      .limit(pageSize)
      .offset(offset)

    const items = withContactEmails(
      rawItems.map((row) => ({
        ...row.person,
        address: row.address,
        contact: row.contact
      }))
    )

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize)
    }
  }

  async getById(id: number) {
    const rows = await db
      .select()
      .from(schema.person)
      .leftJoin(schema.address, eq(schema.person.address_id, schema.address.id))
      .leftJoin(schema.contact, eq(schema.person.contact_id, schema.contact.id))
      .where(eq(schema.person.id, id))

    if (rows.length === 0) return null

    const row = rows[0]
    return withContactEmails([
      {
        ...row.person,
        address: row.address,
        contact: row.contact
      }
    ])[0]
  }

  async create(input: CreatePersonInput) {
    return await db.transaction((tx) => {
      // Create address if provided
      let addressId: number | null = null
      if (input.address) {
        const addressResult = tx
          .insert(schema.address)
          .values({
            street: input.address.street,
            street_number: input.address.streetNumber,
            address_suffix: input.address.addressSuffix,
            zip_code: input.address.zipCode,
            city: input.address.city,
            state: input.address.state,
            country: input.address.country,
            country_code: input.address.countryCode
          })
          .returning()
          .all()
        addressId = addressResult[0].id
      }

      // Create contact if provided
      let contactId: number | null = null
      if (input.contact) {
        const contactResult = tx
          .insert(schema.contact)
          .values({
            email: input.contact.email,
            phone: input.contact.phone,
            mobile_phone: input.contact.mobilePhone,
            no_advertising: input.contact.noAdvertising,
            homepage: input.contact.homepage
          })
          .returning()
          .all()
        contactId = contactResult[0].id
        saveContactEmails(tx, contactId, input.contact.email, input.contact.otherEmails)
      }

      // Create person
      const personResult = tx
        .insert(schema.person)
        .values({
          first_name: input.firstName,
          last_name: input.lastName,
          birthday: input.birthday,
          notes: input.notes,
          address_id: addressId,
          contact_id: contactId
        })
        .returning()
        .all()

      // Fetch with relations
      const created = tx
        .select()
        .from(schema.person)
        .leftJoin(schema.address, eq(schema.person.address_id, schema.address.id))
        .leftJoin(schema.contact, eq(schema.person.contact_id, schema.contact.id))
        .where(eq(schema.person.id, personResult[0].id))
        .all()

      const row = created[0]
      return withContactEmails(
        [
          {
            ...row.person,
            address: row.address,
            contact: row.contact
          }
        ],
        tx
      )[0]
    })
  }

  async update(input: UpdatePersonInput) {
    return await db.transaction((tx) => {
      // Get existing person to check for existing address/contact
      const existing = tx.select().from(schema.person).where(eq(schema.person.id, input.id)).all()
      if (existing.length === 0) throw new Error('Person nicht gefunden')

      const existingPerson = existing[0]

      // Update or create address
      let addressId = existingPerson.address_id
      if (input.address) {
        if (addressId) {
          // Update existing address
          tx.update(schema.address)
            .set({
              street: input.address.street,
              street_number: input.address.streetNumber,
              address_suffix: input.address.addressSuffix,
              zip_code: input.address.zipCode,
              city: input.address.city,
              state: input.address.state,
              country: input.address.country,
              country_code: input.address.countryCode
            })
            .where(eq(schema.address.id, addressId))
            .run()
        } else {
          // Create new address
          const addressResult = tx
            .insert(schema.address)
            .values({
              street: input.address.street,
              street_number: input.address.streetNumber,
              address_suffix: input.address.addressSuffix,
              zip_code: input.address.zipCode,
              city: input.address.city,
              state: input.address.state,
              country: input.address.country,
              country_code: input.address.countryCode
            })
            .returning()
            .all()
          addressId = addressResult[0].id
        }
      }

      // Update or create contact
      let contactId = existingPerson.contact_id
      if (input.contact) {
        if (contactId) {
          // Update existing contact
          tx.update(schema.contact)
            .set({
              email: input.contact.email,
              phone: input.contact.phone,
              mobile_phone: input.contact.mobilePhone,
              no_advertising: input.contact.noAdvertising,
              homepage: input.contact.homepage
            })
            .where(eq(schema.contact.id, contactId))
            .run()
        } else {
          // Create new contact
          const contactResult = tx
            .insert(schema.contact)
            .values({
              email: input.contact.email,
              phone: input.contact.phone,
              mobile_phone: input.contact.mobilePhone,
              no_advertising: input.contact.noAdvertising,
              homepage: input.contact.homepage
            })
            .returning()
            .all()
          contactId = contactResult[0].id
        }
        saveContactEmails(tx, contactId, input.contact.email, input.contact.otherEmails)
      }

      // Update person
      tx.update(schema.person)
        .set({
          first_name: input.firstName,
          last_name: input.lastName,
          birthday: input.birthday,
          notes: input.notes,
          signature_path: input.signaturePath ?? existingPerson.signature_path,
          address_id: addressId,
          contact_id: contactId,
          updated_at: sql`datetime('now')`
        })
        .where(eq(schema.person.id, input.id))
        .run()
      deleteUnusedCompanions(tx, existingPerson)

      // Fetch with relations
      const updated = tx
        .select()
        .from(schema.person)
        .leftJoin(schema.address, eq(schema.person.address_id, schema.address.id))
        .leftJoin(schema.contact, eq(schema.person.contact_id, schema.contact.id))
        .where(eq(schema.person.id, input.id))
        .all()

      const row = updated[0]
      return withContactEmails(
        [
          {
            ...row.person,
            address: row.address,
            contact: row.contact
          }
        ],
        tx
      )[0]
    })
  }

  async delete(id: number) {
    db.transaction((tx) => {
      const [deleted] = tx.delete(schema.person).where(eq(schema.person.id, id)).returning().all()
      if (deleted) deleteUnusedCompanions(tx, deleted)
    })
  }
}
