import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { loadApplication } from '@/lib/notarytrack/applications'
import { EDITABLE_STATUSES } from '@/lib/notarytrack/lifecycle'
import { startDocumentUpload, storeDocument } from '@/lib/notarytrack/store-document'
import { DOCUMENTS_BUCKET } from '@/lib/doctrack/constants'

type Params = { params: Promise<{ id: string }> }

// 'final' is the notarised copy, added once the client has been seen.
const KINDS = ['original', 'identification', 'supporting', 'final']
// A short-lived download link for one document (?doc=<id>).
export async function GET(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  const document = loaded?.documents.find((d) => d.id === new URL(request.url).searchParams.get('doc'))
  if (!loaded || !document) return NextResponse.json({ error: 'Document not found' }, { status: 404 })
  if (document.kind === 'identification' && !loaded.canSeeIdentification) {
    return NextResponse.json({ error: 'Only an owner, admin or the assigned Notary can open ID documents' }, { status: 403 })
  }

  if (document.purged_at) return NextResponse.json({ error: 'This file was removed under the firm\'s retention rules' }, { status: 410 })

  const { data, error } = await supabaseAdmin.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(document.storage_path, 60, { download: document.filename })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logStaffEvent(context, {
    entityType: 'document', entityId: document.id, applicationId: loaded.application.id, eventType: 'document_downloaded',
    metadata: { filename: document.filename },
  })
  return NextResponse.json({ url: data.signedUrl })
}

export async function POST(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const { kind } = body
  if (!KINDS.includes(kind)) {
    return NextResponse.json({ error: `kind (${KINDS.join(', ')}) and file are required` }, { status: 400 })
  }
  const open = kind === 'final'
    ? loaded.facts.status === 'awaiting_notary_action'
    : EDITABLE_STATUSES.includes(loaded.facts.status)
  if (!open) {
    const error = kind === 'final' ? 'The final copy is added after the client has attended' : 'Documents can no longer be added'
    return NextResponse.json({ error }, { status: 400 })
  }
  if (body.step === 'start') {
    const started = await startDocumentUpload(context.tenantId, loaded.application.id, body)
    return started.upload
      ? NextResponse.json(started.upload)
      : NextResponse.json({ error: started.error }, { status: started.status })
  }
  const stored = await storeDocument({
    tenantId: context.tenantId, applicationId: loaded.application.id, kind, path: body.path, filename: body.filename,
    existing: loaded.documents, uploadedBy: context.userId,
  })
  if (!stored.document) return NextResponse.json({ error: stored.error }, { status: stored.status })
  const data = stored.document

  await logStaffEvent(context, {
    entityType: 'document', entityId: data.id, applicationId: loaded.application.id, eventType: 'document_uploaded',
    metadata: { kind, filename: data.filename, version: data.version, sha256: data.sha256 },
  })
  return NextResponse.json({ document: data }, { status: 201 })
}
