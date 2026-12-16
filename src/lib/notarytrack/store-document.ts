import { createHash, randomUUID } from 'crypto'
import { supabaseAdmin } from './context'
import { DOCUMENTS_BUCKET, MAX_DOCUMENT_SIZE, ALLOWED_DOCUMENT_TYPES } from '@/lib/doctrack/constants'

const FILE_TYPES = [
  'application/pdf', 'image/jpeg', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

// Stores one uploaded file as a new version. Used by staff and portal uploads,
// which decide for themselves who may upload what.
export async function storeDocument(input: {
  tenantId: string
  applicationId: string
  kind: string
  file: File
  existing: { kind: string; filename: string; version: number }[]
  uploadedBy: string | null
  byClient?: boolean
}) {
  const { tenantId, applicationId, kind, file } = input
  if (!FILE_TYPES.includes(file.type)) return { error: 'Upload a PDF, DOCX, JPG or PNG', status: 400 }
  if (file.size === 0 || file.size > MAX_DOCUMENT_SIZE) return { error: 'File must be between 1 byte and 25MB', status: 400 }

  const bytes = Buffer.from(await file.arrayBuffer())
  // The stored name is generated; the uploader's name is kept only as a label.
  const path = `${tenantId}/notarytrack/${applicationId}/${randomUUID()}.${ALLOWED_DOCUMENT_TYPES[file.type]}`
  const { error: uploadError } = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).upload(path, bytes, { contentType: file.type })
  if (uploadError) return { error: uploadError.message, status: 500 }

  const version = 1 + Math.max(0, ...input.existing.filter((d) => d.kind === kind && d.filename === file.name).map((d) => d.version))
  const { data, error } = await supabaseAdmin
    .from('notarytrack_documents')
    .insert({
      tenant_id: tenantId,
      application_id: applicationId,
      kind,
      version,
      storage_path: path,
      filename: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      uploaded_by: input.uploadedBy,
      uploaded_by_client: !!input.byClient,
    })
    .select('id, kind, version, filename, sha256')
    .single()
  if (error) {
    await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).remove([path])
    return error.code === '23505'
      ? { error: 'Another upload got there first. Try again', status: 409 }
      : { error: error.message, status: 500 }
  }
  return { document: data }
}
