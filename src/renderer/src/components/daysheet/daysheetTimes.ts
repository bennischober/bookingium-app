import type { DaysheetDto } from '../../../../main/api/schemas/daysheet.schema'

/** The day's times in order; what is after midnight (curfew 01:00) comes last */
export function daysheetTimes(times: DaysheetDto['times']) {
  const order = (time: string) => (time < '06:00' ? `1${time}` : `0${time}`)
  return (Object.keys(times) as Array<keyof DaysheetDto['times']>)
    .filter((key) => times[key] !== '')
    .map((key) => ({ key, time: times[key] }))
    .sort((a, b) => order(a.time).localeCompare(order(b.time)))
}
