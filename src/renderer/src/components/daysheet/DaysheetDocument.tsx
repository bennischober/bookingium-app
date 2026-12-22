import type { ReactNode } from 'react'
import type { DaysheetDto } from '../../../../main/api/schemas/daysheet.schema'
import type { ShowWeather } from '../../../../main/weather/showWeather'
import type { DocumentLang } from '../print/DocumentLanguageSelect'
import { PagedDocument } from '../print/PagedDocument'
import { daysheetTimes } from './daysheetTimes'

// A paper for the band and crew: it keeps its own language, whatever the UI's is

const TEXT = {
  de: {
    title: 'Tagesblatt',
    schedule: 'Ablauf',
    noSchedule: 'Noch keine Zeiten eingetragen.',
    venue: 'Spielort',
    hotel: 'Hotel',
    people: (count: number) => `${count} Personen`,
    contacts: 'Kontakte',
    local: 'Vor Ort',
    promoter: 'Veranstalter',
    weather: 'Wetter',
    rain: (chance: number) => `Regen ${chance} %`,
    gusts: (speed: number) => `Böen bis ${speed} km/h`,
    source: 'Daten: Deutscher Wetterdienst',
    notes: 'Hinweise',
    length: 'Spieldauer',
    clock: (time: string) => `${time} Uhr`,
    locale: 'de-DE',
    times: {
      getIn: 'Get-in',
      loadIn: 'Load-in',
      soundCheckMainAct: 'Soundcheck',
      soundCheckSupport: 'Soundcheck Support',
      dinner: 'Abendessen',
      doors: 'Einlass',
      showTimeSupport: 'Support',
      showTimeMainAct: 'Show',
      curfewStage: 'Curfew Bühne',
      curfewVenue: 'Curfew Club'
    }
  },
  en: {
    title: 'Day sheet',
    schedule: 'Schedule',
    noSchedule: 'No times entered yet.',
    venue: 'Venue',
    hotel: 'Hotel',
    people: (count: number) => `${count} people`,
    contacts: 'Contacts',
    local: 'On site',
    promoter: 'Promoter',
    weather: 'Weather',
    rain: (chance: number) => `rain ${chance}%`,
    gusts: (speed: number) => `gusts up to ${speed} km/h`,
    source: 'Data: Deutscher Wetterdienst',
    notes: 'Notes',
    length: 'Set length',
    clock: (time: string) => time,
    locale: 'en-GB',
    times: {
      getIn: 'Get-in',
      loadIn: 'Load-in',
      soundCheckMainAct: 'Sound check',
      soundCheckSupport: 'Sound check support',
      dinner: 'Dinner',
      doors: 'Doors',
      showTimeSupport: 'Support',
      showTimeMainAct: 'Show',
      curfewStage: 'Stage curfew',
      curfewVenue: 'Venue curfew'
    }
  }
} as const

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5 break-inside-avoid">
      <h2 className="mb-1.5 border-b border-neutral-400 pb-0.5 text-[11pt] font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function DaysheetDocument({
  data,
  weather,
  lang
}: {
  data: DaysheetDto
  weather: ShowWeather | null
  lang: DocumentLang
}) {
  const text = TEXT[lang]
  const times = daysheetTimes(data.times)
  const day = new Date(`${data.date}T00:00:00`).toLocaleDateString(text.locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
  const contacts = [
    { role: text.local, contact: data.localContact },
    { role: text.promoter, contact: data.promoter }
  ].flatMap(({ role, contact }) => (contact ? [{ role, ...contact }] : []))
  const notes = [data.performance, data.notes].map((note) => note.trim()).filter(Boolean)
  const place = (value: NonNullable<DaysheetDto['venue']>) => (
    <>
      <p className="font-medium">{value.name}</p>
      {value.address.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {value.phone && <p>{value.phone}</p>}
    </>
  )
  return (
    <PagedDocument>
      <div className="text-[10pt] leading-relaxed">
        <p className="text-neutral-600">{[text.title, data.tour].filter(Boolean).join(' · ')}</p>
        <h1 className="text-[20pt] leading-tight font-bold">{data.bandName || data.eventName}</h1>
        <p className="mb-6 text-[12pt]">{day}</p>

        <Block title={text.schedule}>
          {times.length === 0 ? (
            <p className="text-neutral-600">{text.noSchedule}</p>
          ) : (
            <table className="w-full">
              <tbody>
                {times.map(({ key, time }) => (
                  <tr key={key} className={key === 'showTimeMainAct' ? 'font-semibold' : undefined}>
                    <td className="w-32 py-0.5 tabular-nums">{text.clock(time)}</td>
                    <td className="py-0.5">{text.times[key]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.showLength && (
            <p className="mt-1 text-neutral-600">
              {text.length}:{' '}
              {/^\d+$/.test(data.showLength) ? `${data.showLength} min` : data.showLength}
            </p>
          )}
        </Block>

        <div className="grid grid-cols-2 gap-x-8">
          {data.venue && <Block title={text.venue}>{place(data.venue)}</Block>}
          {(data.hotel || data.rooms) && (
            <Block title={text.hotel}>
              {data.hotel && place(data.hotel)}
              {data.people ? <p>{text.people(data.people)}</p> : null}
              {data.rooms && <p className="whitespace-pre-line">{data.rooms}</p>}
            </Block>
          )}
        </div>

        {contacts.length > 0 && (
          <Block title={text.contacts}>
            <table className="w-full">
              <tbody>
                {contacts.map((contact) => (
                  <tr key={contact.role}>
                    <td className="w-32 py-0.5 text-neutral-600">{contact.role}</td>
                    <td className="py-0.5 font-medium">{contact.name}</td>
                    <td className="py-0.5">{contact.phone}</td>
                    <td className="py-0.5">{contact.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Block>
        )}

        {weather && (
          <Block title={text.weather}>
            <p>
              {[
                `${weather.tempMin}–${weather.tempMax} °C`,
                weather.rainChance !== null && text.rain(weather.rainChance),
                weather.gustMax !== null && weather.gustMax >= 40 && text.gusts(weather.gustMax)
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            <p className="text-[8pt] text-neutral-600">{text.source}</p>
          </Block>
        )}

        {notes.length > 0 && (
          <Block title={text.notes}>
            {notes.map((note) => (
              <p key={note} className="mb-1 whitespace-pre-line">
                {note}
              </p>
            ))}
          </Block>
        )}
      </div>
    </PagedDocument>
  )
}
