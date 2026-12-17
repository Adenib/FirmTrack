'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useEffect } from 'react'
import UpgradeModal from '@/components/ui/upgrade-modal'
import SupportModal from '@/components/support/support-modal'
import FeedbackPrompt from '@/components/feedback/feedback-prompt'
import Logo from '@/components/brand/logo'
import {
  ClockIcon,
  ReceiptIcon,
  ChartBarIcon,
  FileCheckIcon,
  UsersIcon,
  CalendarIcon,
  SettingsIcon,
  HomeIcon,
  FilePlusIcon,
  ChevronRightIcon,
  MenuIcon,
  XIcon,
  SparkleIcon,
  LaptopIcon,
  ChatBubbleIcon,
  CartIcon,
} from '@/components/brand/icons'

type SubItem = { key: string; label: string; href: string }
type ModuleEntry = {
  key: string
  label: string
  href: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  // Modules with no sub-pages (e.g. DocTrack today) render as a single
  // flat link/button instead of a collapsible group.
  subItems?: SubItem[]
  // Not yet on sale: hidden, even from owners, unless the tenant has it.
  hideUntilActive?: boolean
}

// MovementTrack and TaskTrack live under the HRTrack group (via distinct
// keys), but keep their OWN subscription gating exactly as before (both
// are free modules today; hrtrack is a separate paid one — folding their
// gating into hrtrack would silently turn free functionality paid).
const MODULES: ModuleEntry[] = [
  {
    key: 'timetrack',
    label: 'TimeTrack',
    href: '/timetrack',
    description: 'Log billable and non-billable time, track daily activity, and record quick fee entries.',
    icon: ClockIcon,
    subItems: [
      { key: 'timetrack', label: 'Overview', href: '/timetrack' },
      { key: 'timetrack', label: 'Activity', href: '/timetrack/activity' },
      { key: 'timetrack', label: 'Quick Fee', href: '/timetrack/quick-fee' },
      { key: 'timetrack', label: 'Reports', href: '/timetrack/reports' },
    ],
  },
  {
    key: 'billtrack',
    label: 'BillTrack',
    href: '/billtrack',
    description: 'Generate and send itemized invoices, track payment status, and manage reminder cadence.',
    icon: ReceiptIcon,
    subItems: [
      { key: 'billtrack', label: 'Overview', href: '/billtrack' },
      { key: 'billtrack', label: 'Reports', href: '/billtrack/reports' },
      { key: 'billtrack', label: 'Settings', href: '/billtrack/settings' },
    ],
  },
  {
    key: 'accounttrack',
    label: 'AccountTrack',
    href: '/accounttrack',
    description: 'Double-entry accounting: chart of accounts, trust ledger, budgets, and financial statements.',
    icon: ChartBarIcon,
    subItems: [
      { key: 'accounttrack', label: 'Overview', href: '/accounttrack' },
      { key: 'accounttrack', label: 'Accounting Periods', href: '/accounttrack/accounting-periods' },
      { key: 'accounttrack', label: 'Registers', href: '/accounttrack/registers' },
      { key: 'accounttrack', label: 'Reconciliation', href: '/accounttrack/reconciliation' },
      { key: 'accounttrack', label: 'Chart of Accounts', href: '/accounttrack/chart-of-accounts' },
      { key: 'accounttrack', label: 'Statements', href: '/accounttrack/statements' },
      { key: 'accounttrack', label: 'Lawyer Overview', href: '/accounttrack/lawyer-overview' },
    ],
  },
  {
    key: 'doctrack',
    label: 'DocTrack',
    href: '/doctrack',
    description: 'Matter-linked document storage with version history, an audit trail, and Microsoft 365 linking.',
    icon: FileCheckIcon,
    subItems: [
      { key: 'doctrack', label: 'Documents', href: '/doctrack' },
      { key: 'doctrack', label: 'Settings', href: '/doctrack/settings' },
    ],
  },
  {
    key: 'hrtrack',
    label: 'HRTrack',
    href: '/hrtrack',
    description: 'Attendance, leave requests, performance reviews, and payroll for your team.',
    icon: UsersIcon,
    subItems: [
      { key: 'hrtrack', label: 'Attendance', href: '/hrtrack/attendance' },
      { key: 'movementtrack', label: 'Movement', href: '/hrtrack/movement' },
      { key: 'tasktrack', label: 'Performance', href: '/hrtrack/performance' },
      { key: 'hrtrack', label: 'Requests', href: '/hrtrack/requests' },
      { key: 'hrtrack', label: 'Payroll', href: '/hrtrack/payroll' },
      { key: 'hrtrack', label: 'Reports', href: '/hrtrack/reports' },
    ],
  },
  {
    key: 'aitrack',
    label: 'AITrack',
    href: '/aitrack',
    description: 'AI-assisted document review against a real uploaded file, plus configurable review playbooks.',
    icon: SparkleIcon,
  },
  {
    key: 'assettrack',
    label: 'AssetTrack',
    href: '/assettrack',
    description: 'Laptop repair tickets and IT asset lifecycle tracking, from fault report to return and closure.',
    icon: LaptopIcon,
    subItems: [
      { key: 'assettrack', label: 'Tickets', href: '/assettrack/tickets' },
      { key: 'assettrack', label: 'Asset Register', href: '/assettrack/assets' },
      { key: 'assettrack', label: 'Reports', href: '/assettrack/reports' },
      { key: 'assettrack', label: 'Settings', href: '/assettrack/settings' },
    ],
  },
  {
    key: 'procuretrack',
    label: 'ProcureTrack',
    href: '/procuretrack',
    description: 'Purchase requisitions through approval, RFQ, purchase orders, goods receipt, invoicing, and payment.',
    icon: CartIcon,
    subItems: [
      { key: 'procuretrack', label: 'Requisitions', href: '/procuretrack/requisitions' },
      { key: 'procuretrack', label: 'Vendors', href: '/procuretrack/vendors' },
      { key: 'procuretrack', label: 'Catalog', href: '/procuretrack/catalog' },
      { key: 'procuretrack', label: 'RFQs', href: '/procuretrack/rfqs' },
      { key: 'procuretrack', label: 'Purchase Orders', href: '/procuretrack/purchase-orders' },
      { key: 'procuretrack', label: 'Goods Receipts', href: '/procuretrack/goods-receipts' },
      { key: 'procuretrack', label: 'Invoices', href: '/procuretrack/invoices' },
      { key: 'procuretrack', label: 'Payments', href: '/procuretrack/payments' },
      { key: 'procuretrack', label: 'Contracts', href: '/procuretrack/contracts' },
      { key: 'procuretrack', label: 'Budgets', href: '/procuretrack/budgets' },
      { key: 'procuretrack', label: 'Reports', href: '/procuretrack/reports' },
      { key: 'procuretrack', label: 'Settings', href: '/procuretrack/settings' },
    ],
  },
  {
    key: 'notarytrack',
    label: 'NotaryTrack',
    href: '/notarytrack',
    description: 'Notarisation applications, appointments, payments received and certificate verification.',
    icon: FileCheckIcon,
    hideUntilActive: true,
    subItems: [
      { key: 'notarytrack', label: 'Dashboard', href: '/notarytrack' },
      { key: 'notarytrack', label: 'Applications', href: '/notarytrack/applications' },
      { key: 'notarytrack', label: 'Appointments', href: '/notarytrack/appointments' },
      { key: 'notarytrack', label: 'Payments', href: '/notarytrack/payments' },
      { key: 'notarytrack', label: 'Notaries', href: '/notarytrack/notaries' },
      { key: 'notarytrack', label: 'Services', href: '/notarytrack/services' },
      { key: 'notarytrack', label: 'Cases', href: '/notarytrack/cases' },
      { key: 'notarytrack', label: 'Reports', href: '/notarytrack/reports' },
      { key: 'notarytrack', label: 'Retention', href: '/notarytrack/retention' },
      { key: 'notarytrack', label: 'Audit log', href: '/notarytrack/audit' },
    ],
  },
  {
    key: 'calentrack',
    label: 'CalenTrack',
    href: '/calentrack',
    description: 'Firm calendar for deadlines, hearings, and appointments.',
    icon: CalendarIcon,
    subItems: [
      { key: 'calentrack', label: 'Overview', href: '/calentrack' },
      { key: 'calentrack', label: 'Reports', href: '/calentrack/reports' },
    ],
  },
  {
    key: 'admin',
    label: 'Admin',
    href: '/admin',
    description: 'Manage users, lawyers, clients, matters, billing, security, and data import/export/backup.',
    icon: SettingsIcon,
    subItems: [
      { key: 'admin', label: 'Overview', href: '/admin' },
      { key: 'admin', label: 'Users', href: '/admin/users' },
      { key: 'admin', label: 'Lawyers', href: '/admin/lawyers' },
      { key: 'admin', label: 'Accounts Staff', href: '/admin/accounts-staff' },
      { key: 'admin', label: 'Clients', href: '/admin/clients' },
      { key: 'admin', label: 'Matters', href: '/admin/matters' },
      { key: 'admin', label: 'Import Data', href: '/admin/import' },
      { key: 'admin', label: 'Billing & Pricing', href: '/admin/billing/pricing' },
      { key: 'admin', label: 'Security Log', href: '/admin/security-log' },
      { key: 'admin', label: 'Security Settings', href: '/admin/security-settings' },
    ],
  },
]

type LayoutData = {
  organization: { name: string; plan: string; logoUrl: string | null } | null
  profile: { email: string; role: string } | null
  activeModules: string[]
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [data, setData] = useState<LayoutData>({
    organization: null,
    profile: null,
    activeModules: [],
  })
  const [upgradeModule, setUpgradeModule] = useState<string | null>(null)
  const [showSupportModal, setShowSupportModal] = useState(false)
  // Off-canvas sidebar on narrow (phone) viewports -- closed by default,
  // opened via the mobile top bar's hamburger button, and auto-closed on
  // navigation below (a real page change is the only thing that should
  // dismiss it; expanding a module group or opening the upgrade modal
  // must not, so this can't just be "close on any click inside nav").
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  // Hover-description side panel -- top is captured from the hovered row's
  // own bounding rect so the panel lines up with whatever's being hovered,
  // rather than sitting at a fixed position on the screen.
  const [hovered, setHovered] = useState<{ label: string; description: string; top: number } | null>(null)
  const showHoverPanel = (e: React.MouseEvent<HTMLElement>, label: string, description: string) => {
    setHovered({ label, description, top: e.currentTarget.getBoundingClientRect().top })
  }
  const hideHoverPanel = () => setHovered(null)
  // Which module groups are expanded -- initialized once, below, to just
  // the group containing the current page. Plain component state (no
  // storage persistence): this layout instance persists across
  // client-side navigation for the rest of the session, so manual
  // toggles stay sticky until a full page reload, which is normal
  // collapsible-nav behavior.
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const current = MODULES.find(
      (mod) => pathname === mod.href || mod.subItems?.some((item) => pathname.startsWith(item.href))
    )
    return new Set(current ? [current.key] : [])
  })

  useEffect(() => {
    fetch('/api/layout-data')
      .then((r) => r.json())
      .then(setData)
      .catch(console.error)
  }, [])

  useEffect(() => {
    setMobileNavOpen(false)
  }, [pathname])

  const { organization, profile, activeModules } = data
  // Owner/admin see every module (locked ones included, as an upsell surface).
  // Everyone else only sees modules their tenant currently subscribes to —
  // no "Locked" upsell noise for staff who can't act on it anyway.
  const isPrivileged = profile?.role === 'owner' || profile?.role === 'admin'

  const groupHasAnyActiveItem = (mod: ModuleEntry) =>
    mod.subItems ? mod.subItems.some((item) => activeModules.includes(item.key)) : activeModules.includes(mod.key)

  const visibleModules = MODULES.filter(
    (mod) => groupHasAnyActiveItem(mod) || (isPrivileged && !mod.hideUntilActive)
  )

  const toggleExpanded = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="min-h-screen flex flex-col sm:flex-row">
      {upgradeModule && (
        <UpgradeModal
          module={upgradeModule}
          onClose={() => setUpgradeModule(null)}
        />
      )}

      <FeedbackPrompt />

      {showSupportModal && (
        <SupportModal
          aiSupportActive={activeModules.includes('aitrack')}
          onClose={() => setShowSupportModal(false)}
        />
      )}

      {/* Persistent floating launcher -- reachable from any page, not just
          the sidebar's "Get Support" link, which stays as a secondary
          entry point. Hidden while the modal itself is open. */}
      {!showSupportModal && (
        <button
          type="button"
          onClick={() => setShowSupportModal(true)}
          aria-label="Open support chat"
          className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-brand-blue text-white shadow-lg flex items-center justify-center hover:bg-brand-blue-hover"
        >
          <ChatBubbleIcon className="w-6 h-6" />
        </button>
      )}

      {/* Mobile-only top bar -- the sidebar itself is off-canvas below sm,
          reachable via this hamburger button. */}
      <div className="sm:hidden flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-white sticky top-0 z-20">
        <Logo size="sm" />
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open menu"
          className="p-1.5 -mr-1.5 text-gray-700"
        >
          <MenuIcon className="w-6 h-6" />
        </button>
      </div>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 sm:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-gray-200 flex flex-col transform transition-transform duration-200 ease-in-out sm:static sm:z-auto sm:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <Logo size="sm" />
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close menu"
              className="p-1 -mr-1 text-gray-500 sm:hidden"
            >
              <XIcon className="w-5 h-5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            {organization?.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL, not a static asset
              <img
                src={organization.logoUrl}
                alt=""
                className="w-7 h-7 rounded object-contain border border-gray-200 shrink-0"
              />
            )}
            <p className="font-semibold text-gray-900 truncate">{organization?.name || '...'}</p>
          </div>
          <p className="text-xs text-gray-500 capitalize">{organization?.plan || ''} plan</p>
        </div>

        <nav className="flex-1 overflow-y-auto py-2">
          <Link
            href="/dashboard"
            onMouseEnter={(e) => showHoverPanel(e, 'Dashboard', 'Overview of your organization, role, and active modules.')}
            onMouseLeave={hideHoverPanel}
            className={`flex items-center gap-3 px-4 py-2 text-sm hover:bg-blue-50 ${
              pathname === '/dashboard' ? 'text-brand-blue font-medium bg-blue-50' : 'text-gray-700'
            }`}
          >
            <HomeIcon className="w-[18px] h-[18px]" />
            Dashboard
          </Link>
          <Link
            href="/admin/matters"
            onMouseEnter={(e) => showHoverPanel(e, 'New Matter', 'Open a new matter for an existing or new client.')}
            onMouseLeave={hideHoverPanel}
            className={`flex items-center gap-3 px-4 py-2 text-sm hover:bg-blue-50 ${
              pathname === '/admin/matters' ? 'text-brand-blue font-medium bg-blue-50' : 'text-gray-700'
            }`}
          >
            <FilePlusIcon className="w-[18px] h-[18px]" />
            New Matter
          </Link>

          {visibleModules.map((mod) => {
            const isActive = activeModules.includes(mod.key)

            // No sub-pages -- render as a single flat link/button, same as before.
            if (!mod.subItems) {
              return isActive ? (
                <Link
                  key={mod.key}
                  href={mod.href}
                  onMouseEnter={(e) => showHoverPanel(e, mod.label, mod.description)}
                  onMouseLeave={hideHoverPanel}
                  className={`flex items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-blue-50 ${
                    pathname.startsWith(mod.href) ? 'text-brand-blue font-medium bg-blue-50' : 'text-gray-700'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <mod.icon className="w-[18px] h-[18px]" />
                    {mod.label}
                  </span>
                </Link>
              ) : (
                <button
                  key={mod.key}
                  onClick={() => setUpgradeModule(mod.key)}
                  onMouseEnter={(e) => showHoverPanel(e, mod.label, mod.description)}
                  onMouseLeave={hideHoverPanel}
                  className="w-full flex items-center justify-between gap-3 px-4 py-2 text-sm text-gray-400 hover:bg-gray-50"
                >
                  <span className="flex items-center gap-3">
                    <mod.icon className="w-[18px] h-[18px]" />
                    {mod.label}
                  </span>
                  <span className="text-[10px] uppercase tracking-wide bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                    Locked
                  </span>
                </button>
              )
            }

            const visibleSubItems = isPrivileged
              ? mod.subItems
              : mod.subItems.filter((item) => activeModules.includes(item.key))
            if (visibleSubItems.length === 0) return null

            const isExpanded = expanded.has(mod.key)
            const allLocked = mod.subItems.every((item) => !activeModules.includes(item.key))

            return (
              <div key={mod.key}>
                <button
                  type="button"
                  onClick={() => toggleExpanded(mod.key)}
                  onMouseEnter={(e) => showHoverPanel(e, mod.label, mod.description)}
                  onMouseLeave={hideHoverPanel}
                  className="w-full flex items-center justify-between gap-3 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  <span className="flex items-center gap-3">
                    <mod.icon className="w-[18px] h-[18px]" />
                    {mod.label}
                  </span>
                  <span className="flex items-center gap-2">
                    {allLocked && (
                      <span className="text-[10px] uppercase tracking-wide bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                        Locked
                      </span>
                    )}
                    <ChevronRightIcon
                      className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                    />
                  </span>
                </button>
                {isExpanded &&
                  visibleSubItems.map((item) => {
                    const subActive = activeModules.includes(item.key)
                    const subIsCurrent = pathname === item.href
                    return subActive ? (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-3 pl-10 pr-4 py-1.5 text-sm hover:bg-blue-50 ${
                          subIsCurrent ? 'text-brand-blue font-medium bg-blue-50' : 'text-gray-600'
                        }`}
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <button
                        key={item.href}
                        onClick={() => setUpgradeModule(item.key)}
                        className="w-full flex items-center justify-between gap-3 pl-10 pr-4 py-1.5 text-sm text-gray-400 hover:bg-gray-50"
                      >
                        <span>{item.label}</span>
                        <span className="text-[10px] uppercase tracking-wide bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                          Locked
                        </span>
                      </button>
                    )
                  })}
              </div>
            )
          })}
        </nav>

        <div className="p-4 border-t border-gray-200">
          <p className="text-sm font-medium text-gray-900 truncate">{profile?.email || ''}</p>
          <p className="text-xs text-gray-500 capitalize">{profile?.role || ''}</p>
          <Link href="/account" className="text-xs text-brand-blue hover:underline mt-1 inline-block mr-3">
            My Account
          </Link>
          <a href="/auth/signout" className="text-xs text-brand-blue hover:underline mt-1 inline-block mr-3">
            Sign out
          </a>
          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="text-xs text-brand-blue hover:underline mt-1 inline-block"
          >
            Get Support
          </button>
        </div>
      </aside>

      {hovered && (
        <div
          className="fixed z-50 w-64 bg-white border border-gray-200 rounded-lg shadow-lg p-3 pointer-events-none"
          style={{ left: '17rem', top: Math.min(hovered.top, window.innerHeight - 100) }}
        >
          <p className="text-sm font-semibold text-gray-900">{hovered.label}</p>
          <p className="text-xs text-gray-600 mt-1">{hovered.description}</p>
        </div>
      )}

      <main className="flex-1 bg-gray-50 overflow-y-auto">{children}</main>
    </div>
  )
}
