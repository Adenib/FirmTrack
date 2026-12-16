import { createHash, randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { loadApplication } from '@/lib/notarytrack/applications'
import { EDITABLE_STATUSES } from '@/lib/notarytrack/lifecycle'
import { DOCUMENTS_BUCKET, MAX_DOCUMENT_SIZE, ALLOWED_DOCUMENT_TYPES } from '@/lib/doctrack/constants'

type Params = { params: Promise<{ id: string }> }

// 'final' is the notarised copy, added once the client has been seen.
const KINDS = ['original', 'identification', 'supporting', 'final']
const FILE_TYPES = [
  'application/pdf', 'image/jpeg', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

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
  const form = await request.formData()
  const kind = form.get('kind')
  const file = form.get('file')
  if (typeof kind !== 'string' || !KINDS.includes(kind) || !(file instanceof File)) {
    return NextResponse.json({ error: `kind (${KINDS.join(', ')}) and file are required` }, { status: 400 })
  }
  const open = kind === 'final'
    ? loaded.facts.status === 'awaiting_notary_action'
    : EDITABLE_STATUSES.includes(loaded.facts.status)
  if (!open) {
    const error = kind === 'final' ? 'The final copy is added after the client has attended' : 'Documents can no longer be added'
    return NextResponse.json({ error }, { status: 400 })
  }
  if (!FILE_TYPES.includes(file.type)) return NextResponse.json({ error: 'Upload a PDF, DOCX, JPG or PNG' }, { status: 400 })
  if (file.size === 0 || file.size > MAX_DOCUMENT_SIZE) {
    return NextResponse.json({ error: 'File must be between 1 byte and 25MB' }, { status: 400 })
  }

  const bytes = Buffer.from(await file.arrayBuffer())
  // The stored name is generated; the uploader's name is kept only as a label.
  const path = `${context.tenantId}/notarytrack/${loaded.application.id}/${randomUUID()}.${ALLOWED_DOCUMENT_TYPES[file.type]}`
  const { error: uploadError } = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).upload(path, bytes, { contentType: file.type })
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

  const version = 1 + Math.max(0, ...loaded.documents.filter((d) => d.kind === kind && d.filename === file.name).map((d) => d.version))
  const { data, error } = await supabaseAdmin
    .from('notarytrack_documents')
    .insert({
      tenant_id: context.tenantId,
      application_id: loaded.application.id,
      kind,
      version,
      storage_path: path,
      filename: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      uploaded_by: context.userId,
    })
    .select('id, kind, version, filename, sha256')
    .single()
  if (error) {
    await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).remove([path])
    const clash = error.code === '23505'
    return NextResponse.json({ error: clash ? 'Another upload got there first. Try again' : error.message }, { status: clash ? 409 : 500 })
  }

  await logStaffEvent(context, {
    entityType: 'document', entityId: data.id, applicationId: loaded.application.id, eventType: 'document_uploaded',
    metadata: { kind, filename: data.filename, version, sha256: data.sha256 },
  })
  return NextResponse.json({ document: data }, { status: 201 })
}
