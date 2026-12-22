import {
  createRouter,
  createRootRoute,
  createRoute,
  Outlet,
  redirect
} from '@tanstack/react-router'
import { createHashHistory } from '@tanstack/react-router'
import RootLayout from '@/components/layout/root-layout'
import { ErrorFallback } from '@/components/ErrorFallback'
import { reportError } from '@/lib/errorReporting'
import DashboardPage from '@/pages/DashboardPage'
import Calendar from '@/pages/CalendarPage'
import BandPage from '@/pages/BandPage'
import PersonPage from '@/pages/PersonPage'
import CompanyPage from '@/pages/CompanyPage'
import BankPage from '@/pages/BankPage'
import ReceiptPage from '@/pages/ReceiptPage'
import BankStatementPage from '@/pages/BankStatementPage'
import TripPage from '@/pages/TripPage'
import TourPage from '@/pages/TourPage'
import ProductionPage from '@/pages/ProductionPage'
import ProductionDetailPage from '@/pages/ProductionDetailPage'
import { isProductionTab, type ProductionTab } from '@/components/production/productionFormat'
import AvailabilityPage from '@/pages/AvailabilityPage'
import ReportPage from '@/pages/ReportPage'
import EventPage from '@/pages/EventPage'
import EventHubPage from '@/pages/EventHubPage'
import BandDetailPage from '@/pages/BandDetailPage'
import SettingsPage from '@/pages/SettingsPage'
import CompanyDetailPage from '@/pages/CompanyDetailPage'
import VenueDetailPage from '@/pages/VenueDetailPage'
import VenuePage from '@/pages/VenuePage'
import HotelPage from '@/pages/HotelPage'
import ReleasePage from '@/pages/ReleasePage'
import ReleaseDetailPage from '@/pages/ReleaseDetailPage'
import ContactListPage from '@/pages/ContactListPage'
import MapPage from '@/pages/MapPage'
import MailPage from '@/pages/MailPage'
import MailWindowPage from '@/pages/MailWindowPage'
import PersonDetailPage from '@/pages/PersonDetailPage'
import InvoicePage from '@/pages/InvoicePage'
import InvoiceDetailPage from '@/pages/InvoiceDetailPage'
import InvoicePrintPage from '@/pages/InvoicePrintPage'
import ContractPrintPage from '@/pages/ContractPrintPage'
import OfferPrintPage from '@/pages/OfferPrintPage'
import DaysheetPrintPage from '@/pages/DaysheetPrintPage'
import ManagementContractPrintPage from '@/pages/ManagementContractPrintPage'
import BandAgreementPrintPage from '@/pages/BandAgreementPrintPage'
import { ROUTES } from '@/lib/routing'
import { trackNavigationHistory } from '@/lib/navigationHistory'
import { validateListSearch } from '@/hooks/useListSearchActions'
import { isEventTab, type EventTab } from '@/components/event-hub/constants'
import {
  isBandTab,
  marketingSearch,
  type BandTab,
  type MarketingSearch
} from '@/components/band/constants'
import { isCompanyTab, type CompanyTab } from '@/components/company/constants'
import type { ReminderKind } from '../../main/api/schemas/invoice.schema'
import { isVenueTab, type VenueTab } from '@/components/venue/constants'
import { isPersonTab, type PersonTab } from '@/components/person/constants'
import { isSettingsTab, type SettingsTab } from '@/components/settings/constants'
import { isReleaseTab, type ReleaseTab } from '@/components/release/constants'
import { t } from '../../main/i18n/translate'

const hashHistory = createHashHistory()
// Back/forward buttons in the top bar
trackNavigationHistory(hashHistory)

// The root route is a pass-through. App chrome (sidebar, header) lives in the
// pathless `_app` layout route so that chrome-free routes (e.g. invoice print)
// can opt out of it.
const rootRoute = createRootRoute()

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  component: RootLayout
})

const indexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.dashboard.path,
  component: DashboardPage
})

const calendarRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.calendar.path,
  // #71: an appointment's reminder opens the calendar on its day
  validateSearch: (search: Record<string, unknown>): { day?: string } => ({
    day:
      typeof search.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.day)
        ? search.day
        : undefined
  }),
  component: Calendar
})

const bandRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.bands.path,
  validateSearch: validateListSearch,
  component: BandPage
})

const personRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.persons.path,
  validateSearch: validateListSearch,
  component: PersonPage
})

const personDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/persons/$personId',
  validateSearch: (search: Record<string, unknown>): { tab?: PersonTab } => ({
    tab: isPersonTab(search.tab) ? search.tab : undefined
  }),
  component: PersonDetailPage
})

const companyRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.companies.path,
  validateSearch: validateListSearch,
  component: CompanyPage
})

const bankRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.banks.path,
  validateSearch: validateListSearch,
  component: BankPage
})

const receiptRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.receipts.path,
  validateSearch: validateListSearch,
  component: ReceiptPage
})

const bankStatementRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.bankStatements.path,
  validateSearch: validateListSearch,
  component: BankStatementPage
})

const tripRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.trips.path,
  component: TripPage
})

const tourRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.tours.path,
  validateSearch: (search: Record<string, unknown>): { tour?: string } => ({
    tour: typeof search.tour === 'string' && search.tour ? search.tour : undefined
  }),
  component: TourPage
})

const productionRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.productions.path,
  validateSearch: validateListSearch,
  component: ProductionPage
})

const productionDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/productions/$productionId',
  validateSearch: (search: Record<string, unknown>): { tab?: ProductionTab } => ({
    tab: isProductionTab(search.tab) ? search.tab : undefined
  }),
  component: ProductionDetailPage
})

const availabilityRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.availability.path,
  component: AvailabilityPage
})

const reportRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.reports.path,
  component: ReportPage
})

const clubRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.clubs.path,
  validateSearch: validateListSearch,
  component: () => <VenuePage key="venue" kind="venue" />
})

const festivalRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.festivals.path,
  validateSearch: validateListSearch,
  component: () => <VenuePage key="festival" kind="festival" />
})

// The list before Clubs and Festivals were split
const venueListRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/venues',
  beforeLoad: () => {
    throw redirect({ to: ROUTES.clubs.path, replace: true })
  }
})

const hotelRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.hotels.path,
  validateSearch: validateListSearch,
  component: HotelPage
})

const releaseRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.releases.path,
  validateSearch: validateListSearch,
  component: ReleasePage
})

const releaseDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/releases/$releaseId',
  validateSearch: (search: Record<string, unknown>): { tab?: ReleaseTab } => ({
    tab: isReleaseTab(search.tab) ? search.tab : undefined
  }),
  component: ReleaseDetailPage
})

const contactListRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.contactLists.path,
  component: ContactListPage
})

const mapRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.map.path,
  component: MapPage
})

const mailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.mail.path,
  // #65: a click on a new-mail popup or notification names its account, see MailPage
  validateSearch: (search: Record<string, unknown>): { newMail?: string } => ({
    newMail: typeof search.newMail === 'string' && search.newMail ? search.newMail : undefined
  }),
  component: MailPage
})

const eventRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.events.path,
  validateSearch: validateListSearch,
  component: EventPage
})

const invoiceRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.invoices.path,
  validateSearch: validateListSearch,
  component: InvoicePage
})

const invoiceDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/invoices/$invoiceId',
  component: InvoiceDetailPage
})

const eventHubRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/events/$eventId',
  // The active tab lives in the URL, so returning from a print page (or any
  // back navigation) reopens the tab the user was on
  validateSearch: (search: Record<string, unknown>): { tab?: EventTab } => ({
    tab: isEventTab(search.tab) ? search.tab : undefined
  }),
  component: EventHubPage
})

const bandDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/band/$bandId',
  validateSearch: (search: Record<string, unknown>): { tab?: BandTab } & MarketingSearch => ({
    tab: isBandTab(search.tab) ? search.tab : undefined,
    // the Marketing tab's view (Maßnahmen | Atlas) and the atlas filters; only on that tab
    ...(search.tab === 'marketing' ? marketingSearch(search) : {})
  }),
  component: BandDetailPage
})

const companyDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/companies/$companyId',
  validateSearch: (search: Record<string, unknown>): { tab?: CompanyTab } => ({
    tab: isCompanyTab(search.tab) ? search.tab : undefined
  }),
  component: CompanyDetailPage
})

const validateVenueSearch = (search: Record<string, unknown>): { tab?: VenueTab } => ({
  tab: isVenueTab(search.tab) ? search.tab : undefined
})

const clubDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/clubs/$venueId',
  validateSearch: validateVenueSearch,
  component: VenueDetailPage
})

const festivalDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/festivals/$venueId',
  validateSearch: validateVenueSearch,
  component: VenueDetailPage
})

// Links that do not know the kind (search, follow-ups, memberships) and older links: the page
// moves itself to /clubs/<id> or /festivals/<id> once the venue is loaded
const venueDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/venues/$venueId',
  validateSearch: validateVenueSearch,
  component: VenueDetailPage
})

const settingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: ROUTES.settings.path,
  validateSearch: (search: Record<string, unknown>): { tab?: SettingsTab } => ({
    tab: isSettingsTab(search.tab) ? search.tab : undefined
  }),
  component: SettingsPage
})

// Chrome-free layout for print views (PDF output must not contain app UI)
const printLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_print',
  component: () => <Outlet />
})

const invoicePrintRoute = createRoute({
  getParentRoute: () => printLayoutRoute,
  path: '/invoices/$invoiceId/print',
  // ?email=reminder|dunning: opened to send a Zahlungserinnerung or Mahnung
  validateSearch: (search: Record<string, unknown>): { email?: ReminderKind } => ({
    email: search.email === 'reminder' || search.email === 'dunning' ? search.email : undefined
  }),
  component: InvoicePrintPage
})

const contractPrintRoute = createRoute({
  getParentRoute: () => printLayoutRoute,
  path: '/events/$eventId/contract/print',
  component: ContractPrintPage
})

const offerPrintRoute = createRoute({
  getParentRoute: () => printLayoutRoute,
  path: '/events/$eventId/offer/print',
  component: OfferPrintPage
})

const daysheetPrintRoute = createRoute({
  getParentRoute: () => printLayoutRoute,
  path: '/events/$eventId/daysheet/print',
  component: DaysheetPrintPage
})

const managementContractPrintRoute = createRoute({
  getParentRoute: () => printLayoutRoute,
  path: '/management-contracts/$contractId/print',
  component: ManagementContractPrintPage
})

const bandAgreementPrintRoute = createRoute({
  getParentRoute: () => printLayoutRoute,
  path: '/band-agreements/$agreementId/print',
  component: BandAgreementPrintPage
})

// A mail in its own window (double-click in the mail list), without the app chrome
const mailWindowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/mail/window',
  component: MailWindowPage
})

const routeTree = rootRoute.addChildren([
  appLayoutRoute.addChildren([
    indexRoute,
    calendarRoute,
    bandRoute,
    personRoute,
    personDetailRoute,
    companyRoute,
    bankRoute,
    receiptRoute,
    bankStatementRoute,
    tripRoute,
    tourRoute,
    productionRoute,
    productionDetailRoute,
    availabilityRoute,
    reportRoute,
    clubRoute,
    festivalRoute,
    venueListRoute,
    hotelRoute,
    releaseRoute,
    releaseDetailRoute,
    contactListRoute,
    mapRoute,
    mailRoute,
    eventRoute,
    invoiceRoute,
    invoiceDetailRoute,
    eventHubRoute,
    bandDetailRoute,
    settingsRoute,
    companyDetailRoute,
    clubDetailRoute,
    festivalDetailRoute,
    venueDetailRoute
  ]),
  printLayoutRoute.addChildren([
    invoicePrintRoute,
    contractPrintRoute,
    offerPrintRoute,
    daysheetPrintRoute,
    managementContractPrintRoute,
    bandAgreementPrintRoute
  ]),
  mailWindowRoute
])

export const router = createRouter({
  routeTree,
  history: hashHistory,
  defaultPreload: 'intent',
  // A page that fails to render shows this in its place; the error goes to the local log
  defaultErrorComponent: ({ reset }) => (
    <ErrorFallback onRetry={reset} retryLabel={t('Erneut versuchen')} />
  ),
  defaultOnCatch: (error, info) => reportError(error, info.componentStack ?? undefined)
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
