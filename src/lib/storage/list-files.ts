import type { SupabaseClient } from '@supabase/supabase-js'

// Every file path under a storage folder, at any depth. list() returns one
// level and one page at a time, and marks a sub-folder with a null id.
export async function listStorageFiles(client: SupabaseClient, bucket: string, folder: string): Promise<string[]> {
  const paths: string[] = []
  let offset = 0
  for (;;) {
    const { data: entries, error } = await client.storage.from(bucket).list(folder, { limit: 1000, offset })
    if (error) throw new Error(`Could not list ${bucket}/${folder}: ${error.message}`)
    if (!entries?.length) return paths
    offset += entries.length
    for (const entry of entries) {
      const path = `${folder}/${entry.name}`
      if (entry.id === null) paths.push(...(await listStorageFiles(client, bucket, path)))
      else paths.push(path)
    }
  }
}
