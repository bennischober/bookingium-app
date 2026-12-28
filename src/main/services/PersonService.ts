import { injectable, inject } from 'tsyringe'
import { deleteLogoFile } from '../utils/fileStorage'
import { removeOwnerFolder } from '../utils/documentStorage'
import { PersonRepository } from '../repositories/PersonRepository'
import { scheduleFollowUpCalendarUpdate } from './CalendarFeedService'
import type { CreatePersonInput, UpdatePersonInput } from '../api/schemas/person.schema'
import { PaginationInput } from '../api/schemas/base.schema'

@injectable()
export class PersonService {
  constructor(@inject(PersonRepository) private personRepository: PersonRepository) {}

  async getAllPersons() {
    return await this.personRepository.getAll()
  }

  async getAllPersonsPaginated(pagination: PaginationInput) {
    return await this.personRepository.getAllPaginated(pagination)
  }

  async getPersonById(id: number) {
    return await this.personRepository.getById(id)
  }

  async createPerson(input: CreatePersonInput) {
    return await this.personRepository.create(input)
  }

  async updatePerson(input: UpdatePersonInput) {
    const before = await this.personRepository.getById(input.id)
    const updated = await this.personRepository.update(input)
    // Only once the new state is stored: a cancelled form must not cost the old image
    if (before?.signature_path && before.signature_path !== updated.signature_path) {
      await deleteLogoFile(before.signature_path).catch((error) => console.error(error))
    }
    scheduleFollowUpCalendarUpdate()
    return updated
  }

  async deletePerson(id: number) {
    const before = await this.personRepository.getById(id)
    await this.personRepository.delete(id)
    scheduleFollowUpCalendarUpdate()
    // Rows go with the owner (trigger); the files are removed here
    await removeOwnerFolder('person', id).catch((error) => console.error(error))
    if (before?.signature_path) {
      await deleteLogoFile(before.signature_path).catch((error) => console.error(error))
    }
  }
}
