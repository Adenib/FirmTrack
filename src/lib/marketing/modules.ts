import {
  ClockIcon,
  ReceiptIcon,
  ChartBarIcon,
  UsersIcon,
  CalendarIcon,
  SettingsIcon,
  FileCheckIcon,
  LaptopIcon,
  CartIcon,
} from '@/components/brand/icons'

export type MarketingModule = {
  slug: string
  title: string
  tagline: string
  icon: React.ComponentType<{ className?: string }>
  features: string[]
  screenshotAlt: string
}

// Slugs match the sidebar's own module keys (src/app/(app)/layout.tsx) --
// one shared vocabulary for "which module is this" across the marketing
// site and the app itself.
export const MARKETING_MODULES: MarketingModule[] = [
  {
    slug: 'timetrack',
    title: 'TimeTrack',
    tagline: 'Every billable minute, captured without the busywork.',
    icon: ClockIcon,
    features: [
      'Log billable and non-billable time against any matter',
      'Quick Fee entry for fast, simple time capture',
      'Firmwide activity log and reporting',
      'Desktop agent integration for automatic activity tracking',
    ],
    screenshotAlt: 'The TimeTrack time sheet, showing saved entries logged against real matters',
  },
  {
    slug: 'billtrack',
    title: 'BillTrack',
    tagline: 'Turn tracked time into invoices your clients actually pay.',
    icon: ReceiptIcon,
    features: [
      'Turn unbilled time and disbursements into itemized invoices',
      'Automated payment reminders with a configurable cadence',
      'Pause or resume reminders on a per-invoice basis',
      'Firmwide billing reports and outstanding balances',
    ],
    screenshotAlt: 'A BillTrack invoice showing its total, amount paid, status, and due date',
  },
  {
    slug: 'accounttrack',
    title: 'AccountTrack',
    tagline: 'Real double-entry accounting, built for legal practice.',
    icon: ChartBarIcon,
    features: [
      'Full chart of accounts and double-entry journal postings',
      'Trust and retainer ledgers with running balances',
      'Budgets for lawyers and matters',
      'Accounting period close/reopen controls',
      'Financial statements at a glance',
    ],
    screenshotAlt: 'AccountTrack registers showing a trust ledger entry for a client matter',
  },
  {
    slug: 'doctrack',
    title: 'DocTrack',
    tagline: 'Matter-linked document storage your firm can trust.',
    icon: FileCheckIcon,
    features: [
      'Matter-linked document storage with full version history',
      'A complete audit trail of every document action',
      'Link files directly from OneDrive, Outlook, and SharePoint -- no duplicate copies',
      'Configurable document retention policies',
      'Role-based access down to the matter level',
    ],
    screenshotAlt: 'DocTrack showing uploaded documents linked to their matters, with AI review available',
  },
  {
    slug: 'hrtrack',
    title: 'HRTrack',
    tagline: 'Attendance, leave, performance, and payroll in one place.',
    icon: UsersIcon,
    features: [
      'Clock in/out attendance with GPS-verified office/remote tagging',
      'Leave, redeployment, grievance, and exit requests with an approval workflow',
      'Performance evaluations',
      'Payroll runs with automatic payslip generation',
    ],
    screenshotAlt: 'HRTrack attendance, showing clock-in status and a firmwide attendance log',
  },
  {
    slug: 'calentrack',
    title: 'CalenTrack',
    tagline: 'A shared firm calendar so nothing falls through the cracks.',
    icon: CalendarIcon,
    features: [
      'Shared firmwide calendar for deadlines and appointments',
      'Events linked to matters and time entries',
      'Calendar reporting',
    ],
    screenshotAlt: 'CalenTrack showing scheduled meetings and deadlines linked to matters',
  },
  {
    slug: 'admin',
    title: 'Admin',
    tagline: 'Full control over your firm, its people, and its security.',
    icon: SettingsIcon,
    features: [
      'Manage users, roles, and permissions',
      'Manage lawyers, categories, and billing rates',
      'Client and matter management with conflict-of-interest checks',
      'Bulk data import',
      'Security audit log and multi-factor authentication enforcement',
      'Full data backup, and restore into a new organization',
    ],
    screenshotAlt: 'The Admin section, showing every management area from Users to Security Log',
  },
  {
    slug: 'assettrack',
    title: 'AssetTrack',
    tagline: 'Every laptop fault, decision, and repair -- tracked to closure.',
    icon: LaptopIcon,
    features: [
      'Employee-reported laptop tickets with status tracking end to end',
      'Repair-vs-replace cost guidance based on your own replacement costs',
      'A full IT asset register with warranty and lifecycle status',
      'Vendor referral, parts, and resolution tracking with a full audit trail',
    ],
    screenshotAlt: 'AssetTrack showing a laptop repair ticket moving through triage to resolution',
  },
  {
    slug: 'procuretrack',
    title: 'ProcureTrack',
    tagline: 'From requisition to payment, every purchase traceable end to end.',
    icon: CartIcon,
    features: [
      'Requisition, approval, RFQ, purchase order, goods receipt, and invoicing in one chain',
      'Configurable approval thresholds by amount and department -- no hard-coded limits',
      'Automatic 3-way match between purchase order, goods receipt, and invoice',
      'Department budgets, a shared vendor registry, and a vendor self-service portal',
    ],
    screenshotAlt: 'ProcureTrack showing a purchase order moving through approval to payment',
  },
  {
    slug: 'notarytrack',
    title: 'NotaryTrack',
    tagline: 'Notarisation from the first request to a certificate anyone can check.',
    icon: FileCheckIcon,
    features: [
      'A client portal to apply, upload documents and follow progress -- clients sign in by email link',
      'Manual identity checks, and only your active Notary can approve and record the notarial act',
      'Record the payments your firm receives directly, with printable receipts',
      'Appointment booking, email notifications and a full history on every application',
      'Certificates with a QR code that anyone can use to check them online',
      'A dashboard and reports covering workload, turnaround and money received',
    ],
    screenshotAlt: 'The NotaryTrack dashboard showing applications at each stage and upcoming appointments',
  },
]

export function getMarketingModule(slug: string): MarketingModule | undefined {
  return MARKETING_MODULES.find((m) => m.slug === slug)
}
