import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { loadOwnApplication, logClientEvent, requireClient } from '@/lib/notarytrack/portal'
import { startDocumentUpload, storeDocument } from '@/lib/notarytrack/store-document'
import { DOCUMENTS_BUCKET } from '@/lib/doctrack/constants'

type Params = { params: Promise<{ slug: string; id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
const MAX_CLIENT_UPLOADS = 20

// Their own uploads, and the certified copy once the application is complete.
export async function GET(request: Request, { params }: Params) {
  const { slug, id } = await params
  const { session, response } = await requireClient(slug)
  if (response) return response
  const loaded = await loadOwnApplication(session, id)
  const wanted = new URL(request.url).searchParams.get('doc')
  const document = loaded?.documents.find((d) => d.id === wanted
    && (d.uploaded_by_client || (loaded.application.status === 'completed' && d.id === loaded.finalDocument?.id)))
  if (!loaded || !document) return bad('Document not found', 404)
  if (document.purged_at) return bad('This file has been removed by the firm', 410)

  const { data, error } = await supabaseAdmin.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(document.storage_path, 60, { download: document.filename })
  if (error) return bad(error.message, 500)
  await logClientEvent(session, {
    entityType: 'document', entityId: document.id, applicationId: loaded.application.id, eventType: 'document_downloaded',
  })
  return NextResponse.json({ url: data.signedUrl })
}

export async function POST(request: Request, { params }: Params) {
  const { slug, id } = await params
  const { session, response } = await requireClient(slug)
  if (response) return response
  const loaded = await loadOwnApplication(session, id)
  if (!loaded) return bad('Application not found', 404)
  if (!['draft', 'correction_required'].includes(loaded.facts.status)) return bad('Documents can no longer be added')
  if (loaded.documents.filter((d) => d.uploaded_by_client).length >= MAX_CLIENT_UPLOADS) {
    return bad('You have reached the upload limit. Contact the firm')
  }

  const body = await request.json().catch(() => ({}))
  const { kind } = body
  if (!['original', 'identification', 'supporting'].includes(kind)) return bad('Choose what the file is, and the file')
  if (body.step === 'start') {
    const started = await startDocumentUpload(session.firm.id, loaded.application.id, body)
    return started.upload ? NextResponse.json(started.upload) : bad(started.error!, started.status)
  }
  const stored = await storeDocument({
    tenantId: session.firm.id, applicationId: loaded.application.id, kind, path: body.path, filename: body.filename,
    existing: loaded.documents, uploadedBy: null, byClient: true,
  })
  if (!stored.document) return bad(stored.error!, stored.status)
  const { document } = stored
  await logClientEvent(session, {
    entityType: 'document', entityId: document.id, applicationId: loaded.application.id, eventType: 'document_uploaded',
    metadata: { kind, filename: document.filename, version: document.version, sha256: document.sha256 },
  })
  return NextResponse.json({ document }, { status: 201 })
}
