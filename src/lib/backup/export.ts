import { createClient } from '@supabase/supabase-js'
import { RESTORE_ORDER } from './tenant-tables'
import { listStorageFiles } from '@/lib/storage/list-files'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export type ExportedFile = { zipPath: string; buffer: Buffer }

export type TenantExport = {
  manifest: {
    exported_at: string
    organization_name: string
    tables: string[]
    excluded_tables: string[]
  }
  data: {
    organization: Record<string, unknown>
    users: Record<string, unknown>[]
  } & Record<string, Record<string, unknown>[]>
  files: ExportedFile[]
}

const EXCLUDED_TABLES = ['microsoft_graph_tokens', 'agent_api_keys', 'mfa_backup_codes', 'vendor_portal_users',
  'support_requests', 'support_messages', 'ai_inbox_digest_runs', 'app_feedback_prompts']

// Every bucket used here keeps a tenant's files under {tenantId}/.
async function exportBucketFiles(bucket: string, tenantId: string): Promise<ExportedFile[]> {
  const files: ExportedFile[] = []
  for (const path of await listStorageFiles(supabaseAdmin, bucket, tenantId)) {
    const { data: blob, error } = await supabaseAdmin.storage.from(bucket).download(path)
    if (!blob) throw new Error(`Could not download ${bucket}/${path}: ${error?.message}`)
    files.push({ zipPath: `files/${bucket}/${path}`, buffer: Buffer.from(await blob.arrayBuffer()) })
  }
  return files
}

// Reads every matching row. Supabase caps a single response (1,000 rows by
// default), so keep asking until a page comes back empty. A read error fails
// the export: a backup that is quietly missing a table is worse than none.
async function readAllRows(table: string, column: string, values: string[], orderBy: string) {
  const rows: Record<string, unknown>[] = []
  for (;;) {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select('*')
      .in(column, values)
      .order(orderBy)
      .range(rows.length, rows.length + 999)
    if (error) throw new Error(`Could not read ${table}: ${error.message}`)
    if (!data?.length) return rows
    rows.push(...data)
  }
}

export async function exportTenantData(tenantId: string): Promise<TenantExport> {
  const { data: organization, error: orgError } = await supabaseAdmin
    .from('organizations')
    .select('*')
    .eq('id', tenantId)
    .single()
  if (orgError || !organization) throw new Error(orgError?.message || 'Organization not found')

  const users = await readAllRows('users', 'tenant_id', [tenantId], 'id')

  const data: TenantExport['data'] = { organization, users }

  // documents' ids are needed up front so document_versions (which has no
  // tenant_id column of its own) can be scoped via its parent instead.
  let documentIds: string[] = []

  for (const table of RESTORE_ORDER) {
    let rows: Record<string, unknown>[] = []
    if (table.scope) {
      const parentIds = table.name === 'document_versions' ? documentIds : []
      // Batched so a large tenant's id list doesn't overflow the request URL.
      for (let i = 0; i < parentIds.length; i += 100) {
        rows.push(...(await readAllRows(table.name, table.scope.parentIdColumn, parentIds.slice(i, i + 100), 'id')))
      }
    } else {
      rows = await readAllRows(table.name, 'tenant_id', [tenantId], table.idColumn ?? 'tenant_id')
    }
    data[table.name] = rows
    if (table.name === 'documents') documentIds = rows.map((r) => r.id as string)
  }

  const files = [
    ...(await exportBucketFiles('documents', tenantId)),
    ...(await exportBucketFiles('request-attachments', tenantId)),
    ...(await exportBucketFiles('logos', tenantId)),
  ]

  return {
    manifest: {
      exported_at: new Date().toISOString(),
      organization_name: organization.name,
      tables: ['organization', 'users', ...RESTORE_ORDER.map((t) => t.name)],
      excluded_tables: EXCLUDED_TABLES,
    },
    data,
    files,
  }
}
