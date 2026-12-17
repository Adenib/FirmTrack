import type { ApplicationStatus } from '@/lib/notarytrack/lifecycle'

export type Detail = {
  firmName: string
  isAssignedNotary: boolean
  mfaVerified: boolean
  act: { act_type: string; performed_at: string; enr_reference: string | null; enr_not_applicable_reason: string | null; notary_name: string | null; registration_number: string | null } | null
  certificate: { certificate_number: string; status: string; withdrawn_reason: string | null; document_hash: string; verify_url: string; qr: string } | null
  balance: number
  payments: { id: string; amount: number; method: string; reference: string | null; received_on: string; reverses_id: string | null; reason: string | null; receipt_number: string | null; reversed: boolean; recorded_by_name: string | null }[]
  appointments: { id: string; office: string | null; confirmed_at: string | null; requested_at: string | null; status: string }[]
  application: {
    reference: string
    status: ApplicationStatus
    status_reason: string | null
    fee: number
    currency: string
    fee_waived_reason: string | null
    notes: string | null
    notary_id: string | null
    client: { full_name: string; email: string; phone: string | null; company_name: string | null }
    service: { name: string; category: string; required_documents: string[]; witnesses_required: number }
  }
  documents: { id: string; kind: string; version: number; filename: string; sha256: string; can_view: boolean; purged_at: string | null }[]
  signatories: { id: string; full_name: string; role: string }[]
  checks: { id: string; signatory_id: string | null; id_type: string; id_number_last4: string | null; outcome: string; checked_at: string; checked_by_name: string | null }[]
  notaries: { id: string; name: string; usable: boolean }[]
  history: { id: string; event_type: string; reason: string | null; actor_name: string | null; created_at: string }[]
  actions: { to: ApplicationStatus; label: string; needsReason: boolean; blocked: string | null }[]
  canEdit: boolean
  canManage: boolean
}

export const input = 'border border-gray-300 rounded-md px-3 py-2 text-sm'
export const button = 'bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50'
export const card = 'bg-white border border-gray-200 rounded-lg p-4 mb-4'
export const json = (method: string, payload: unknown): RequestInit => ({
  method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
})

// Sends a change, reloads the application and shows any refusal.
export type Run = (url: string, init: RequestInit) => Promise<boolean>
