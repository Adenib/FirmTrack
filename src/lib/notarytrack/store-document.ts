import { createHash } from 'crypto'
import { supabaseAdmin } from './context'
import { prepareUpload, readUpload } from '@/lib/storage/direct-upload'
import { DOCUMENTS_BUCKET } from '@/lib/doctrack/constants'

const FILE_TYPES = [
  'application/pdf', 'image/jpeg', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]
const prefixFor = (tenantId: string, applicationId: string) => `${tenantId}/notarytrack/${applicationId}/`

export function startDocumentUpload(tenantId: string, applicationId: string, file: { type: unknown; size: unknown }) {
  return prepareUpload(prefixFor(tenantId, applicationId), FILE_TYPES, file)
}

// Records an uploaded file as a new version. Used by staff and portal uploads,
// which decide for themselves who may upload what.
export async function storeDocument(input: {
  tenantId: string
  applicationId: string
  kind: string
  path: unknown
  filename: unknown
  existing: { kind: string; filename: string; version: number; storage_path: string }[]
  uploadedBy: string | null
  byClient?: boolean
}) {
  const { tenantId, applicationId, kind } = input
  if (input.existing.some((d) => d.storage_path === input.path)) return { error: 'That file is already added', status: 409 }
  const uploaded = await readUpload(prefixFor(tenantId, applicationId), FILE_TYPES, input.path)
  if (!uploaded.bytes) return { error: uploaded.error!, status: uploaded.status! }
  const { path, type, bytes } = uploaded
  const filename = (typeof input.filename === 'string' && input.filename.trim().slice(0, 200)) || 'document'

  const version = 1 + Math.max(0, ...input.existing.filter((d) => d.kind === kind && d.filename === filename).map((d) => d.version))
  const { data, error } = await supabaseAdmin
    .from('notarytrack_documents')
    .insert({
      tenant_id: tenantId,
      application_id: applicationId,
      kind,
      version,
      storage_path: path,
      filename,
      mime_type: type,
      size_bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      uploaded_by: input.uploadedBy,
      uploaded_by_client: !!input.byClient,
    })
    .select('id, kind, version, filename, sha256')
    .single()
  if (error) {
    // A clash can mean this same file was recorded a moment ago, so keep it.
    if (error.code === '23505') return { error: 'Another upload got there first. Try again', status: 409 }
    await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).remove([path])
    return { error: error.message, status: 500 }
  }
  return { document: data }
}
