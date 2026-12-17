import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { dueForPurge } from '@/lib/notarytrack/retention'
import { DOCUMENTS_BUCKET } from '@/lib/doctrack/constants'

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

async function retentionYears(tenantId: string): Promise<number | null> {
  const { data } = await supabaseAdmin.from('notarytrack_settings').select('retention_years').eq('tenant_id', tenantId).maybeSingle()
  return data?.retention_years ?? null
}

// Applications whose files are past the firm's retention period.
export async function GET() {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const years = await retentionYears(context.tenantId)
  if (!years) return NextResponse.json({ years: null, due: [] })
  const due = await dueForPurge(context.tenantId, years)
  return NextResponse.json({ years, due: due.map(({ files, ...a }) => ({ ...a, file_count: files.length })) })
}

// Removes the files of the applications an owner approves: { application_ids }.
// The application, payments, certificate and history stay; only the stored
// files go. The list is worked out again here, so an id that is not due is ignored.
export async function POST(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const body = await request.json()
  if (!Array.isArray(body.application_ids) || body.application_ids.length === 0 || body.application_ids.length > 100) {
    return bad('Choose between 1 and 100 applications')
  }
  const years = await retentionYears(context.tenantId)
  if (!years) return bad('Set a retention period first')

  const wanted = new Set<string>(body.application_ids)
  const due = (await dueForPurge(context.tenantId, years)).filter((a) => wanted.has(a.id))
  if (due.length === 0) return bad('None of those applications are past the retention period', 409)

  const purged: string[] = []
  const failed: string[] = []
  for (const application of due) {
    const removed = await supabaseAdmin.storage.from(DOCUMENTS_BUCKET).remove(application.files)
    if (removed.error) { failed.push(application.reference); continue }
    // Marked only once the files are gone.
    const marked = await supabaseAdmin
      .from('notarytrack_documents')
      .update({ purged_at: new Date().toISOString() })
      .eq('tenant_id', context.tenantId)
      .eq('application_id', application.id)
      .is('purged_at', null)
    if (marked.error) { failed.push(application.reference); continue }
    purged.push(application.reference)
    await logStaffEvent(context, {
      entityType: 'application', entityId: application.id, applicationId: application.id, eventType: 'files_purged',
      reason: `Past the ${years}-year retention period`, metadata: { files: application.files.length },
    })
  }
  return NextResponse.json({ purged, failed })
}
