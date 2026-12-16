import type { ApplicationStatus } from '@/lib/notarytrack/lifecycle'

export type PortalDetail = {
  firmName: string
  clientName: string
  application: { reference: string; status: ApplicationStatus; fee: number; currency: string; reason: string | null }
  service: { name: string; required_documents: string[] }
  documents: { id: string; kind: string; filename: string; version: number }[]
  balance: number
  paymentInstructions: string | null
  payments: { id: string; amount: number; method: string; reference: string | null; received_on: string; receipt_number: string | null; reversed: boolean; reverses_id: string | null }[]
  appointments: { id: string; office: string | null; status: string; confirmed_at: string | null; requested_at: string | null }[]
  certificate: { certificate_number: string; valid: boolean; verify_url: string } | null
  canEdit: boolean
}
