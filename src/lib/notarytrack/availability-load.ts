import { supabaseAdmin } from './context'
import { availabilityProblem } from './availability'

export async function loadAvailability(tenantId: string, notaryId: string) {
  const [hours, timeOff] = await Promise.all([
    supabaseAdmin.from('notarytrack_availability').select('id, weekday, start_time, end_time')
      .eq('tenant_id', tenantId).eq('notary_id', notaryId).order('weekday').order('start_time'),
    supabaseAdmin.from('notarytrack_time_off').select('id, starts_on, ends_on, reason')
      .eq('tenant_id', tenantId).eq('notary_id', notaryId).order('starts_on'),
  ])
  if (hours.error || timeOff.error) throw new Error((hours.error || timeOff.error)!.message)
  return { hours: hours.data, timeOff: timeOff.data }
}

export async function notaryUnavailableReason(tenantId: string, notaryId: string, at: Date): Promise<string | null> {
  const { hours, timeOff } = await loadAvailability(tenantId, notaryId)
  return availabilityProblem(hours, timeOff, at)
}
