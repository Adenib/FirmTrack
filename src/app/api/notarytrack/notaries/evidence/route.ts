import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { prepareUpload, readUpload } from '@/lib/storage/direct-upload'
import { DOCUMENTS_BUCKET } from '@/lib/doctrack/constants'

const EVIDENCE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

async function findProfile(id: string, tenantId: string) {
  const { data } = await supabaseAdmin
    .from('notarytrack_notary_profiles')
    .select('id, status, evidence_path')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  return data
}

// A short-lived link to the uploaded evidence, for owners and admins.
export async function GET(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const profile = await findProfile(new URL(request.url).searchParams.get('id') || '', context.tenantId)
  if (!profile?.evidence_path) return NextResponse.json({ error: 'No evidence on file' }, { status: 404 })

  const { data, error } = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).createSignedUrl(profile.evidence_path, 60)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ url: data.signedUrl })
}

export async function POST(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const body = await request.json().catch(() => ({}))
  if (typeof body.id !== 'string') return NextResponse.json({ error: 'id and file are required' }, { status: 400 })
  const profile = await findProfile(body.id, context.tenantId)
  if (!profile) return NextResponse.json({ error: 'Notary profile not found' }, { status: 404 })

  // Earlier evidence is kept.
  const prefix = `${context.tenantId}/notarytrack/notaries/${profile.id}-`
  if (body.step === 'start') {
    const started = await prepareUpload(prefix, EVIDENCE_TYPES, body)
    return started.upload
      ? NextResponse.json(started.upload)
      : NextResponse.json({ error: started.error }, { status: started.status })
  }
  const uploaded = await readUpload(prefix, EVIDENCE_TYPES, body.path)
  if (!uploaded.path) return NextResponse.json({ error: uploaded.error }, { status: uploaded.status })
  const { path } = uploaded

  // New evidence means the profile has to be verified again.
  const reset = ['verified', 'active'].includes(profile.status)
    ? { status: 'pending', verified_by: null, verified_at: null }
    : {}
  const { error } = await supabaseAdmin
    .from('notarytrack_notary_profiles')
    .update({ evidence_path: path, updated_at: new Date().toISOString(), ...reset })
    .eq('id', profile.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logStaffEvent(context, {
    entityType: 'notary_profile', entityId: profile.id, eventType: 'evidence_uploaded',
    metadata: { path, previous_status: profile.status },
  })
  return NextResponse.json({ ok: true }, { status: 201 })
}
