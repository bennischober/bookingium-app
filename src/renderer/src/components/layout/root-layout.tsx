import { AppSidebar } from '@/components/app-sidebar'
import { AppBreadcrumbs } from '@/components/layout/app-breadcrumbs'
import { HistoryNav } from '@/components/layout/history-nav'
import { QuickCreateMenu } from '@/components/layout/quick-create-menu'
import { SyncStatus } from '@/components/layout/sync-status'
import { ImportMenu } from '@/components/layout/import-menu'
import { PdfToolsButton } from '@/components/layout/pdf-tools-button'
import { StaffAccessStatus } from '@/components/layout/staff-access-status'
import { CompanyEnrichmentHost } from '@/components/company/CompanyEnrichmentHint'
import { SidebarToggle } from '@/components/layout/sidebar-toggle'
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Outlet, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Bell, Download, Mail } from 'lucide-react'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import SearchButton from '@/components/ui/search-command-button'
import { ShortcutsHelp } from '@/components/ShortcutsHelp'
import { WhatsNewHost } from '@/components/WhatsNewHost'
import { t } from '../../../../main/i18n/translate'

export default function RootLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [collapsed, toggleSidebar] = useSidebarCollapsed(pathname)
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  // Sync: another computer's changes arrived; every open list and page shows them (the mail
  // queries are this computer's own and stay as they are)
  useEffect(
    () =>
      window.api.onDataChanged(() => {
        void queryClient.invalidateQueries({
          predicate: (query) => {
            const [path] = query.queryKey as unknown[]
            return !(Array.isArray(path) && path[0] === 'mail')
          }
        })
      }),
    [queryClient]
  )
  // #65: "E-Mail öffnen" in the tray menu, a click on a new-mail notification (with its
  // account: the mail page then opens that account's newest unread mail)
  useEffect(
    () =>
      window.api.onOpenMailPage(
        (accountId) => void navigate({ to: '/mail', search: { newMail: accountId } })
      ),
    [navigate]
  )
  // #65: new mail while the app has focus. Not on the mail page, which lists it anyway; one
  // popup at a time (a newer one replaces it), gone after a few seconds
  useEffect(
    () =>
      window.api.onNewMail((notice) => {
        if (router.state.location.pathname.startsWith('/mail')) return
        toast.info(notice.title, {
          id: 'new-mail',
          icon: <Mail className="size-4" />,
          description: notice.body,
          duration: 6000,
          action: {
            label: t('Anzeigen'),
            onClick: () => void navigate({ to: '/mail', search: { newMail: notice.accountId } })
          }
        })
      }),
    [navigate, router]
  )
  // #49: a newer version is downloaded; it is installed when the app closes, or right away
  const installUpdate = trpcReact.updates.install.useMutation({
    onError: (error) =>
      toast.error(t('Update kann nicht installiert werden'), { description: error.message })
  })
  useEffect(
    () =>
      window.api.onUpdateReady((update) => {
        toast.info(
          t('Bookingium {{value}} ist bereit', { value: update.version ?? '' }).replace('  ', ' '),
          {
            id: 'update-ready',
            icon: <Download className="size-4" />,
            description: t('Das Update wird beim Schließen installiert.'),
            duration: 15000,
            action: { label: t('Jetzt neu starten'), onClick: () => installUpdate.mutate() }
          }
        )
      }),
    // the mutation object changes on every render; its mutate is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  // #142: a click on a reminder notification opens the dashboard, whose card lists the follow-ups
  useEffect(() => window.api.onOpenDashboard(() => void navigate({ to: '/' })), [navigate])
  // #71: a click on an appointment's reminder opens its day in the calendar
  useEffect(
    () => window.api.onOpenCalendar((day) => void navigate({ to: '/calendar', search: { day } })),
    [navigate]
  )
  // #142: a reminder while the app has focus, as a popup; counts only. #71: an appointment's
  // (with its day) has its own popup and opens the calendar.
  useEffect(
    () =>
      window.api.onReminder((notice) => {
        const { day } = notice
        toast.info(notice.title, {
          id: day ? 'appointment-reminder' : 'reminder',
          icon: <Bell className="size-4" />,
          description: notice.body,
          duration: 8000,
          action: {
            label: t('Anzeigen'),
            onClick: () =>
              void (day ? navigate({ to: '/calendar', search: { day } }) : navigate({ to: '/' }))
          }
        })
      }),
    [navigate]
  )

  return (
    // Fixed frame (window height): only the content area scrolls, so list
    // pages can pin their toolbar, column headers and status line
    <SidebarProvider defaultOpen={true} className="h-svh overflow-hidden">
      {/* Fixed-width sidebar; the content column may shrink below its
          content's width (min-w-0), so wide tables scroll inside their own
          frame instead of widening the window and squeezing the sidebar */}
      <AppSidebar collapsible="none" collapsed={collapsed} className="shrink-0" />
      <SidebarInset className="min-h-0 min-w-0">
        <header className="flex h-16 shrink-0 items-center gap-4 border-b px-4">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarToggle collapsed={collapsed} onToggle={toggleSidebar} />
            <HistoryNav />
            <AppBreadcrumbs />
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* Most used first: search, PDF tools, import, the main action, then help apart */}
            <StaffAccessStatus />
            <SyncStatus />
            <SearchButton />
            <PdfToolsButton />
            <ImportMenu />
            <QuickCreateMenu />
            <div className="mx-1 h-6 w-px bg-border" aria-hidden />
            <ShortcutsHelp />
          </div>
        </header>
        {/* H6: the gutter is reserved HERE, on the element that actually scrolls, not on
            <html>. On <html> it cost 15px of dead space at the right of every page even
            when nothing could scroll (measured: body 869px against an 884px viewport), which
            read as a mysterious empty strip. */}
        <div
          className="flex min-h-0 min-w-0 flex-1 overflow-auto [scrollbar-gutter:stable]"
          data-testid="content-scroll"
        >
          <Outlet />
        </div>
        <CompanyEnrichmentHost />
        <WhatsNewHost />
      </SidebarInset>
    </SidebarProvider>
  )
}
