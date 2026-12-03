import {
  Building2,
  CalendarDays,
  ChartGantt,
  ChartColumn,
  Disc3,
  FileText,
  Guitar,
  Hotel,
  Inbox,
  Landmark,
  LayoutDashboard,
  Mails,
  Map as MapIcon,
  PartyPopper,
  MapPin,
  Music2,
  Plane,
  ClipboardList,
  Receipt,
  Settings,
  Tent,
  Users,
  type LucideIcon
} from 'lucide-react'
import { TERMS } from '../../../main/api/terms'
import { t } from '../../../main/i18n/translate'

/**
 * A route information object containing the path, title, group and icon, and its Alt+digit
 * shortcut if it has one.
 */
export type RouteInfo = {
  path: string
  title: string
  group: string
  icon: LucideIcon
  shortcut?: string
}

/**
 * A grouped route with a title and an array of route items.
 */
export type GroupedRoute = {
  title: string
  items: RouteInfo[]
}

/**
 * The application's top-level pages in menu order, grouped by what they are for: planning
 * the shows, the money, the contacts, communication, administration. The Alt+digit shortcuts
 * are given per page (the ten used most), so reordering the menu moves none of them.
 * The icons are shared by the menu and the search palette.
 */
export const ROUTES = {
  dashboard: {
    path: '/',
    title: t('Dashboard'),
    group: t('Planung'),
    icon: LayoutDashboard,
    shortcut: '1'
  },
  calendar: {
    path: '/calendar',
    title: t('Kalender'),
    group: t('Planung'),
    icon: CalendarDays,
    shortcut: '2'
  },
  events: {
    path: '/events',
    title: TERMS.event.plural,
    group: t('Planung'),
    icon: Music2,
    shortcut: '3'
  },
  // #232: advancing and ticket sales of a tour's shows
  tours: {
    path: '/tours',
    title: t('Touren'),
    group: t('Planung'),
    icon: ClipboardList,
    shortcut: '4'
  },
  // Own events (festivals, shows) we promote: line-up, timetable, advancing, duties, budget
  productions: {
    path: '/productions',
    title: t('Eigene Events'),
    group: t('Planung'),
    icon: PartyPopper
  },
  // Bands by day: shows, options, other agencies' bookings and Sperrtermine
  availability: {
    path: '/availability',
    title: t('Belegungsplan'),
    group: t('Planung'),
    icon: ChartGantt
  },
  // #289: the label copies of the releases
  releases: { path: '/releases', title: t('Releases'), group: t('Planung'), icon: Disc3 },
  // Shown only while its switch in the settings is on (#102)
  map: { path: '/map', title: t('Karte'), group: t('Planung'), icon: MapIcon },
  invoices: {
    path: '/invoices',
    title: TERMS.invoice.plural,
    group: t('Finanzen'),
    icon: FileText,
    shortcut: '5'
  },
  // #225
  receipts: { path: '/receipts', title: t('Belege'), group: t('Finanzen'), icon: Receipt },
  trips: { path: '/trips', title: t('Reisekosten'), group: t('Finanzen'), icon: Plane },
  // Shows, fees and invoices of a year; closed in staff access
  reports: { path: '/reports', title: t('Auswertung'), group: t('Finanzen'), icon: ChartColumn },
  bands: {
    path: '/band',
    title: TERMS.band.plural,
    group: t('Kontakte'),
    icon: Guitar,
    shortcut: '6'
  },
  persons: {
    path: '/persons',
    title: TERMS.person.plural,
    group: t('Kontakte'),
    icon: Users,
    shortcut: '7'
  },
  companies: {
    path: '/companies',
    title: TERMS.company.plural,
    group: t('Kontakte'),
    icon: Building2,
    shortcut: '8'
  },
  // Both are venues in the database (venue.kind); the detail page lives under the list of its kind
  clubs: {
    path: '/clubs',
    title: TERMS.club.plural,
    group: t('Kontakte'),
    icon: MapPin,
    shortcut: '9'
  },
  festivals: { path: '/festivals', title: TERMS.festival.plural, group: t('Kontakte'), icon: Tent },
  hotels: { path: '/hotels', title: TERMS.hotel.plural, group: t('Kontakte'), icon: Hotel },
  mail: {
    path: '/mail',
    title: t('E-Mail'),
    group: t('Kommunikation'),
    icon: Inbox,
    shortcut: '0'
  },
  // Mailing lists: who gets a mailing, next to the mail it goes out with
  contactLists: {
    path: '/contact-lists',
    title: TERMS.contactList.plural,
    group: t('Kommunikation'),
    icon: Mails
  },
  banks: { path: '/banks', title: TERMS.bank.plural, group: t('Verwaltung'), icon: Landmark },
  settings: { path: '/settings', title: t('Einstellungen'), group: t('Verwaltung'), icon: Settings }
} as const satisfies Record<string, RouteInfo>

/**
 * Groups the routes by their group property.
 * @param isShown leaves a route out of the menu (a page while its experimental switch is off)
 * @returns An array of grouped routes.
 */
export const getGroupedRoutes = (
  isShown: (route: RouteInfo) => boolean = () => true
): GroupedRoute[] => {
  const grouped = new Map<string, RouteInfo[]>()

  Object.values(ROUTES).forEach((route) => {
    if (!isShown(route)) return
    const group = grouped.get(route.group) || []
    group.push(route)
    grouped.set(route.group, group)
  })

  return Array.from(grouped.entries()).map(([title, items]) => ({
    title,
    items
  }))
}

/**
 * Alt+digit shortcuts in key order: Alt+1 ... Alt+9, then Alt+0.
 */
export const ROUTE_SHORTCUTS: Array<{ key: string; route: RouteInfo }> = (
  Object.values(ROUTES) as RouteInfo[]
)
  .filter((route) => route.shortcut !== undefined)
  .map((route) => ({ key: route.shortcut!, route }))
  .sort((a, b) => (a.key === '0' ? 10 : Number(a.key)) - (b.key === '0' ? 10 : Number(b.key)))

export const getRouteShortcut = (path: string): string | undefined =>
  ROUTE_SHORTCUTS.find((shortcut) => shortcut.route.path === path)?.key

/**
 * Whether a menu route is active for the current path: its own page and its
 * detail pages (e.g. /events for /events/3, /persons for /persons/1).
 * The dashboard ('/') only matches itself.
 */
export const isRouteActive = (routePath: string, currentPath: string): boolean => {
  if (routePath === '/') return currentPath === '/'
  return currentPath === routePath || currentPath.startsWith(`${routePath}/`)
}
