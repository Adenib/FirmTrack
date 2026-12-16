import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { loadApplication, syncStatus } from '@/lib/notarytrack/applications'
import { FOLLOWING_STATUSES } from '@/lib/notarytrack/lifecycle'
import { METHOD_LABELS } from '@/lib/notarytrack/payments'

type Params = { params: Promise<{ id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// Money the firm received directly: { action: 'payment' | 'reversal' | 'waiver' }.
export async function POST(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return bad('Application not found', 404)
  const { application, facts, balance } = loaded
  const body = await request.json()
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''

  const record = async (entityId: string, eventType: 'payment_recorded' | 'payment_reversed' | 'fee_waived', metadata: Record<string, unknown>) => {
    await logStaffEvent(context, {
      entityType: 'payment', entityId, applicationId: application.id, eventType,
      reason: reason || undefined, metadata,
    })
    await syncStatus(context, application.id)
    after(() => notify(context.tenantId, application.id, eventType, context.userId))
  }
  const insert = async (row: Record<string, unknown>) =>
    supabaseAdmin
      .from('notarytrack_payments')
      .insert({ tenant_id: context.tenantId, application_id: application.id, recorded_by: context.userId, currency: application.currency, ...row })
      .select('id')
      .single()

  if (body.action === 'payment') {
    if (!FOLLOWING_STATUSES.includes(facts.status)) return bad('Payments are recorded once the Notary has approved')
    const amount = Number(body.amount)
    if (!(amount > 0) || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) return bad('Enter an amount greater than zero')
    if (amount > balance) return bad(`Only ${application.currency} ${balance.toLocaleString()} is outstanding`)
    if (!(body.method in METHOD_LABELS)) return bad('Choose how it was paid')
    // A day's grace so the client's timezone being ahead of the server's is fine.
    const latest = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    const receivedOn = String(body.received_on || new Date().toISOString().slice(0, 10))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn) || Number.isNaN(Date.parse(receivedOn)) || receivedOn > latest) {
      return bad('Enter the date the money was received')
    }
    const { data, error } = await insert({
      amount, method: body.method, received_on: receivedOn, reference: String(body.reference || '').trim() || null,
    })
    if (error) return bad(error.message, 500)
    await record(data.id, 'payment_recorded', { amount, method: body.method })
    return NextResponse.json({ payment: data }, { status: 201 })
  }

  if (body.action === 'reversal') {
    const original = loaded.payments.find((p) => p.id === body.payment_id && !p.reverses_id)
    if (!original) return bad('Payment not found', 404)
    if (!reason) return bad('Give a reason')
    const { data, error } = await insert({
      amount: -Number(original.amount), method: original.method, reverses_id: original.id, reason,
    })
    if (error) return error.code === '23505' ? bad('That payment was already reversed', 409) : bad(error.message, 500)
    await record(data.id, 'payment_reversed', { amount: -Number(original.amount), reverses_id: original.id })
    return NextResponse.json({ payment: data }, { status: 201 })
  }

  if (body.action === 'waiver') {
    if (facts.status !== 'approved' || balance === 0) return bad('There is no outstanding fee to waive')
    if (!reason) return bad('Give a reason')
    const { error } = await supabaseAdmin
      .from('notarytrack_applications')
      .update({ fee_waived_reason: reason, fee_waived_by: context.userId, updated_at: new Date().toISOString() })
      .eq('id', application.id)
      .eq('tenant_id', context.tenantId)
    if (error) return bad(error.message, 500)
    await record(application.id, 'fee_waived', { amount: balance })
    return NextResponse.json({ ok: true })
  }

  return bad('Unknown action')
}
