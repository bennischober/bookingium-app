import { useRef, useState } from 'react'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { FormFooter } from './FormActions'
import { ImageDropBox } from './ImageDropBox'
import { FormBody } from './FormFields'
import { useAppForm } from './appForm'
import { AddressFormFields } from './AddressFormFields'
import { ContactFormFields } from './ContactFormFields'
import { addressDefaults, contactDefaults } from './formDefaults'
import type { z } from 'zod'
import type { CreatePersonInput, PersonDto } from '../../../../main/api/schemas/person.schema'
import { t } from '../../../../main/i18n/translate'

interface PersonFormProps {
  person?: PersonDto
  onSubmit: (
    data: z.infer<typeof CreatePersonInput> & { id?: number; signaturePath?: string }
  ) => void
  onCancel: () => void
  // Create mode only: values a new person starts with (a mail's sender, say)
  prefill?: { firstName?: string; lastName?: string; email?: string }
}

// What a PDF can embed (the travel expense report)
const SIGNATURE_EXTENSIONS = ['png', 'jpg', 'jpeg'] as const

export function PersonForm({ person, onSubmit, onCancel, prefill }: PersonFormProps) {
  const [signaturePath, setSignaturePath] = useState(person?.signaturePath ?? '')
  const signatureInputRef = useRef<HTMLInputElement>(null)

  const setSignature = async (sourcePath: string) => {
    if (!person || !sourcePath) return
    const fileName = `person_${sourcePath.split(/[\\/]/).pop()}`
    const upload = await window.api.uploadLogo(person.id, sourcePath, fileName)
    if (upload.success && upload.relativePath) setSignaturePath(upload.relativePath)
    else toast.error(t('Bild konnte nicht übernommen werden'), { description: upload.error })
  }

  const form = useAppForm({
    defaultValues: {
      firstName: person?.firstName || prefill?.firstName || '',
      lastName: person?.lastName || prefill?.lastName || '',
      birthday: person?.birthday || null,
      notes: person?.notes || '',
      address: addressDefaults(person?.address),
      contact: {
        ...contactDefaults(person?.contact),
        email: person?.contact?.email || prefill?.email || ''
      }
    },
    onSubmit: async ({ value }) => {
      onSubmit(person ? { ...value, id: person.id, signaturePath } : value)
    }
  })

  return (
    <FormBody form={form}>
      <div className="space-y-4">
        <h3 className="text-lg font-semibold">{t('Persönliche Angaben')}</h3>

        <div className="grid grid-cols-2 gap-4">
          <form.AppField name="firstName">
            {(field) => <field.TextField label={t('Vorname')} required />}
          </form.AppField>
          <form.AppField name="lastName">
            {(field) => <field.TextField label={t('Nachname')} required />}
          </form.AppField>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <form.AppField name="birthday">
            {(field) => <field.TextField label={t('Geburtstag')} type="date" nullIfEmpty />}
          </form.AppField>
        </div>

        <form.AppField name="notes">
          {(field) => <field.TextareaField label={t('Anmerkungen')} rows={3} />}
        </form.AppField>

        {/* The image is stored under the person's id, so the person has to exist already */}
        {person && (
          <div className="space-y-2">
            <Label>{t('Unterschrift für Reisekostenabrechnungen (optional)')}</Label>
            <input
              ref={signatureInputRef}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void setSignature(window.api.getPathForFile(file))
              }}
            />
            <div className="flex items-center gap-3">
              <ImageDropBox
                path={signaturePath}
                empty={t('Keine Unterschrift')}
                alt={t('Unterschrift')}
                extensions={SIGNATURE_EXTENSIONS}
                onFile={(path) => void setSignature(path)}
              />
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => signatureInputRef.current?.click()}
                >
                  {t('Bild auswählen…')}
                </Button>
                {signaturePath && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSignaturePath('')}
                  >
                    {t('Entfernen')}
                  </Button>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t(
                'PNG oder JPG. Wird mit dem Tagesdatum in die Reisekostenabrechnungen dieser Person eingesetzt.'
              )}
            </p>
          </div>
        )}
      </div>

      <Separator />

      <AddressFormFields form={form} />

      <Separator />

      <ContactFormFields form={form} showNoAdvertising />

      <FormFooter onCancel={onCancel}>{person ? t('Speichern') : t('Anlegen')}</FormFooter>
    </FormBody>
  )
}
