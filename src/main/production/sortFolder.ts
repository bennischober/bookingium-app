// An own event's folder (contracts, invoices, daysheets of many acts) sorted by act: a file goes
// to the band its path, name or opening text names. Pure, no I/O (tests/production_folder.test.ts).

import { keyOf } from '../showfolder/extract'

export type FolderBand = { bandId: number; bandName: string; eventId: number | null }

/** Letters and digits only: "Die Beispiele" and "die_beispiele" read alike */
const compact = (value: string): string => keyOf(value).replace(/ /g, '')

/**
 * The band a file is about: the longest band name found in `hay` (path and name first, the
 * text only when `text` is given). Acts of the event win over other stored bands, so a support
 * act named inside a headliner's contract does not pull the file away.
 */
export function bandOfFile(
  hay: { path: string; text?: string },
  bands: FolderBand[]
): FolderBand | null {
  const sources = [compact(hay.path), hay.text ? compact(hay.text) : '']
  for (const source of sources) {
    if (!source) continue
    const found = bands
      .filter(
        (band) => compact(band.bandName).length >= 4 && source.includes(compact(band.bandName))
      )
      .sort(
        (a, b) =>
          Number(b.eventId !== null) - Number(a.eventId !== null) ||
          compact(b.bandName).length - compact(a.bandName).length
      )
    if (found.length > 0) return found[0]
  }
  return null
}
