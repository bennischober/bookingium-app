import type { ActDto } from '../../../../main/api/schemas/production.schema'

// The timetable's geometry, kept pure so it can be tested: minutes on the festival day (a set
// ending after midnight runs on past 24:00), the hours the grid shows and the sets that overlap
// on one stage.

/** Minutes after 00:00 of "HH:MM"; times before 06:00 count as the night after the day */
export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  const value = hours * 60 + minutes
  return hours < 6 ? value + 24 * 60 : value
}

export type PlacedAct = ActDto & { start: number; end: number }

/** The acts of one day with stage and times, as minutes; an end before the start ends next day */
export function placedActs(acts: ActDto[], date: string): PlacedAct[] {
  return acts
    .filter((act) => act.date === date && act.stageId !== null && act.setStart && act.setEnd)
    .map((act) => {
      const start = minutesOf(act.setStart as string)
      let end = minutesOf(act.setEnd as string)
      if (end <= start) end += 24 * 60
      return { ...act, start, end }
    })
}

/** Whole hours the grid spans: the day's sets with an hour around them; 14:00-24:00 when empty */
export function hourRange(acts: PlacedAct[]): { from: number; to: number } {
  if (acts.length === 0) return { from: 14, to: 24 }
  const from = Math.max(0, Math.floor(Math.min(...acts.map((act) => act.start)) / 60) - 1)
  const to = Math.ceil(Math.max(...acts.map((act) => act.end)) / 60) + 1
  return { from, to }
}

/** Event ids of sets that overlap another set on the same stage */
export function overlapping(acts: PlacedAct[]): Set<number> {
  const clashes = new Set<number>()
  for (const a of acts) {
    for (const b of acts) {
      if (a.eventId < b.eventId && a.stageId === b.stageId && a.start < b.end && b.start < a.end) {
        clashes.add(a.eventId)
        clashes.add(b.eventId)
      }
    }
  }
  return clashes
}

/** The festival's days from start to end, ISO */
export function daysOf(startDate: string, endDate: string): string[] {
  const days: string[] = []
  const day = new Date(`${startDate}T00:00:00Z`)
  while (day.toISOString().slice(0, 10) <= endDate && days.length < 31) {
    days.push(day.toISOString().slice(0, 10))
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return days
}

/** "HH:MM" of minutes on the grid (past midnight shows as the next day's time) */
export const clock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
