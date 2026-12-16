import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { DOCUMENTS_BUCKET, MAX_DOCUMENT_SIZE, ALLOWED_DOCUMENT_TYPES } from '@/lib/doctrack/constants'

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

  const form = await request.formData()
  const id = form.get('id')
  const file = form.get('file')
  if (typeof id !== 'string' || !(file instanceof File)) {
    return NextResponse.json({ error: 'id and file are required' }, { status: 400 })
  }
  if (!EVIDENCE_TYPES.includes(file.type)) return NextResponse.json({ error: 'Upload a PDF, JPG or PNG' }, { status: 400 })
  if (file.size > MAX_DOCUMENT_SIZE) return NextResponse.json({ error: 'File must be 25MB or smaller' }, { status: 400 })

  const profile = await findProfile(id, context.tenantId)
  if (!profile) return NextResponse.json({ error: 'Notary profile not found' }, { status: 404 })

  // The name is generated, so the uploader's file name never reaches the path.
  // Earlier evidence is kept.
  const path = `${context.tenantId}/notarytrack/notaries/${profile.id}-${Date.now()}.${ALLOWED_DOCUMENT_TYPES[file.type]}`
  const { error: uploadError } = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).upload(path, file, { contentType: file.type })
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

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
