// Browser side of an upload: ask the app for an address, send the file to
// storage, then ask the app to record it. Returns the last response.
export async function uploadFile(
  endpoint: string,
  file: File,
  fields: Record<string, string> = {},
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<Response> {
  const post = (body: Record<string, unknown>) => send(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...fields, ...body }),
  })
  const failed = () => Response.json({ error: 'The upload did not go through. Check your connection and try again' }, { status: 502 })
  try {
    const started = await post({ step: 'start', type: file.type, size: file.size })
    if (!started.ok) return started
    const { path, url } = await started.json()
    const stored = await fetch(url, { method: 'PUT', headers: { 'content-type': file.type }, body: file })
    if (!stored.ok) return failed()
    return await post({ step: 'finish', path, filename: file.name })
  } catch {
    return failed()
  }
}
