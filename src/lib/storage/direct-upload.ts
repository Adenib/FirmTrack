import { randomUUID } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { DOCUMENTS_BUCKET, MAX_DOCUMENT_SIZE, ALLOWED_DOCUMENT_TYPES } from '@/lib/doctrack/constants'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Files go from the browser straight to storage, because the host caps the size
// of a request to the app. The app hands out a one-off upload address, then
// checks what actually arrived before recording it.

// Where a file waits between being sent and being recorded. Tied to the tenant
// and to whoever is uploading, so nobody can record another person's upload.
export const pendingPrefix = (tenantId: string, ownerId: string) => `${tenantId}/pending-uploads/${ownerId}/`

export const isJsonRequest = (request: Request) => (request.headers.get('content-type') || '').includes('application/json')

export const cleanFilename = (name: unknown) => (typeof name === 'string' && name.trim().slice(0, 200)) || 'document'

export async function discardUpload(path: string) {
  await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).remove([path])
}

export async function prepareUpload(prefix: string, allowed: string[], file: { type: unknown; size: unknown }) {
  if (typeof file.type !== 'string' || !allowed.includes(file.type)) {
    return { error: `Upload a ${allowed.map((t) => ALLOWED_DOCUMENT_TYPES[t].toUpperCase()).join(', ')} file`, status: 400 }
  }
  if (typeof file.size !== 'number' || file.size <= 0 || file.size > MAX_DOCUMENT_SIZE) {
    return { error: 'File must be between 1 byte and 25MB', status: 400 }
  }
  // The stored name is generated; the uploader's name is kept only as a label.
  const path = `${prefix}${randomUUID()}.${ALLOWED_DOCUMENT_TYPES[file.type]}`
  const { data, error } = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).createSignedUploadUrl(path)
  if (error) return { error: error.message, status: 500 }
  return { upload: { path, url: data.signedUrl } }
}

// `prefix` ties the path to what the caller was allowed to upload to, so a
// path from another firm or application is refused.
export async function readUpload(prefix: string, allowed: string[], path: unknown) {
  const name = typeof path === 'string' && path.startsWith(prefix) ? path.slice(prefix.length) : ''
  const extension = /^[0-9a-f-]{36}\.([a-z]+)$/.exec(name)?.[1]
  const type = allowed.find((t) => ALLOWED_DOCUMENT_TYPES[t] === extension)
  if (!type) return { error: 'Upload not recognised. Choose the file again', status: 400 }

  const { data, error } = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).download(path as string)
  if (error) return { error: 'The file did not arrive. Choose it again', status: 400 }
  const bytes = Buffer.from(await data.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_DOCUMENT_SIZE) {
    await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).remove([path as string])
    return { error: 'File must be between 1 byte and 25MB', status: 400 }
  }
  return { path: path as string, type, bytes }
}
