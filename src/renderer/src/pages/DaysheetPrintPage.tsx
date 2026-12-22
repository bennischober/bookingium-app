import { useState } from 'react'
import { useCanGoBack, useNavigate, useParams, useRouter } from '@tanstack/react-router'
import { ArrowLeft, Mail } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { buildFileName } from '@/lib/fileName'
import { Button } from '@/components/ui/button'
import { PrintActions } from '@/components/print/PrintActions'
import {
  DocumentLanguageSelect,
  type DocumentLang
} from '@/components/print/DocumentLanguageSelect'
import { DaysheetDocument } from '@/components/daysheet/DaysheetDocument'
import { t } from '../../../main/i18n/translate'

/** The day sheet (Tagesblatt) of a show: to print, save as PDF or mail to the band */
export default function DaysheetPrintPage() {
  const { eventId } = useParams({ strict: false })
  const navigate = useNavigate()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const id = Number(eventId)
  const enabled = Number.isInteger(id) && id > 0
  const [lang, setLang] = useState<DocumentLang>('de')
  const [mailing, setMailing] = useState(false)
  // Never a cached copy: a changed time must be on the sheet
  const query = trpcReact.daysheet.get.useQuery(id, { enabled, cacheTime: 0 })
  // Without a forecast (offline, too far ahead) the sheet leaves the weather out
  const weather = trpcReact.weather.forEvent.useQuery(id, { enabled, retry: false })
  const data = query.data

  if (query.isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        {t('Tagesblatt wird geladen…')}
      </div>
    )
  }
  if (!data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">
          {query.error?.message ?? t('Event nicht gefunden.')}
        </p>
        <Button variant="outline" onClick={() => navigate({ to: '/events' })}>
          <ArrowLeft className="h-4 w-4" /> {t('Zurück zu den Events')}
        </Button>
      </div>
    )
  }

  const fileName = buildFileName([
    lang === 'en' ? 'Day sheet' : 'Tagesblatt',
    data.bandName,
    data.venue?.name,
    data.date
  ])
  const sendMail = async () => {
    setMailing(true)
    try {
      const result = await window.api.sendDaysheetEmail(id, `${fileName}.pdf`, lang)
      if (!result.success)
        toast.error(t('E-Mail konnte nicht vorbereitet werden'), { description: result.error })
      else if (result.sent) toast.success(t('Tagesblatt verschickt'))
    } finally {
      setMailing(false)
    }
  }

  return (
    <div className="min-h-screen bg-neutral-200 py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex w-[210mm] items-center justify-between print:hidden">
        <Button
          variant="outline"
          onClick={() =>
            canGoBack
              ? router.history.back()
              : navigate({ to: '/events/$eventId', params: { eventId: String(id) } })
          }
        >
          <ArrowLeft className="h-4 w-4" /> {t('Zurück')}
        </Button>
        <div className="flex items-center gap-2">
          <DocumentLanguageSelect value={lang} onChange={setLang} />
          <Button variant="outline" disabled={mailing} onClick={() => void sendMail()}>
            <Mail className="h-4 w-4" /> {t('An die Band mailen')}
          </Button>
          <PrintActions fileName={fileName} />
        </div>
      </div>
      <DaysheetDocument data={data} weather={weather.data ?? null} lang={lang} />
    </div>
  )
}
