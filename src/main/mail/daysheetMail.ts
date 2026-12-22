import type { DaysheetDto } from '../api/schemas/daysheet.schema'
import type { ComposeDraft } from './composeWindow'
import type { Lang } from './invoiceEmail'

/** The mail a day sheet goes to the band with; the PDF holds everything else */
export function daysheetMail(data: DaysheetDto, to: string[], lang: Lang): ComposeDraft {
  const [year, month, day] = data.date.split('-')
  const date = `${day}.${month}.${year}`
  const show = [data.venue?.name, date].filter(Boolean).join(', ')
  return lang === 'en'
    ? {
        to: to.join(', '),
        subject: `Day sheet: ${data.bandName} – ${show}`,
        body: `Hello,\n\nplease find attached the day sheet for ${show}.\n\nKind regards`
      }
    : {
        to: to.join(', '),
        subject: `Tagesblatt: ${data.bandName} – ${show}`,
        body: `Hallo zusammen,\n\nanbei das Tagesblatt für ${show}.\n\nViele Grüße`
      }
}
