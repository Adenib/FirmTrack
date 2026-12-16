import { describe, it, expect } from 'vitest'
import { createTestTenant, supabaseAdmin } from '../helpers/test-client'
import { deleteOrganization } from '@/lib/creator/delete-organization'
import { listStorageFiles } from '@/lib/storage/list-files'

describe('deleting an organization', () => {
  it('removes its files, including ones nested more than one folder deep', async () => {
    const tenant = await createTestTenant('DeleteFiles')
    const t = tenant.tenantId
    const paths = [`${t}/matter/a.txt`, `${t}/vendors/vendor-id/b.txt`]
    for (const p of paths) await supabaseAdmin.storage.from('documents').upload(p, new Blob(['x']), { contentType: 'text/plain' })
    expect(await listStorageFiles(supabaseAdmin, 'documents', t)).toHaveLength(2)

    const result = await deleteOrganization(supabaseAdmin, t)

    expect(await listStorageFiles(supabaseAdmin, 'documents', t)).toEqual([])
    expect(result.tableErrors).toEqual([])
  })
})
