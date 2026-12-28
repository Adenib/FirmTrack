// Publishes the how-to guides in docs/blog/*.md to the live blog_posts table.
// Each file starts with YAML-ish frontmatter (title, slug, excerpt).
// Upserts on slug, so re-running updates existing posts in place (keeping
// their original published_at). Usage:
//   node scripts/publish-blog-guides.mjs            -> dry run (lists posts)
//   node scripts/publish-blog-guides.mjs --publish  -> writes to the database
import fs from 'node:fs'
import path from 'node:path'

for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }
const publish = process.argv.includes('--publish')

const dir = path.join('docs', 'blog')
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()

function parse(file) {
  const raw = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!m) throw new Error(`${file}: missing frontmatter`)
  const meta = {}
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/)
    if (kv) meta[kv[1]] = kv[2].trim().replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"')
  }
  for (const k of ['title', 'slug', 'excerpt']) if (!meta[k]) throw new Error(`${file}: missing ${k}`)
  return { ...meta, content: m[2].trim() + '\n' }
}

const posts = files.map(parse)

const existingRes = await fetch(`${URL}/rest/v1/blog_posts?select=slug,published_at`, { headers })
const existing = new Map((await existingRes.json()).map((p) => [p.slug, p.published_at]))

// Stagger published_at by a minute so the blog index keeps a stable order
// (getting-started first as newest).
const order = (s) => (s === 'how-to-get-started-with-firmtrack' ? 1 : 0)
posts.sort((a, b) => order(a.slug) - order(b.slug) || a.slug.localeCompare(b.slug))
const base = Date.now()

for (const [i, p] of posts.entries()) {
  const words = p.content.split(/\s+/).length
  const action = existing.has(p.slug) ? 'update' : 'insert'
  console.log(`${action.padEnd(6)} ${p.slug} (${words} words) — ${p.title}`)
  if (!publish) continue
  const now = new Date().toISOString()
  const row = {
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt,
    content: p.content,
    author_name: 'FirmTrack Team',
    status: 'published',
    published_at: existing.get(p.slug) || new Date(base + i * 60_000).toISOString(),
    updated_at: now,
  }
  const res = await fetch(`${URL}/rest/v1/blog_posts?on_conflict=slug`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row),
  })
  if (!res.ok) throw new Error(`${p.slug}: ${res.status} ${await res.text()}`)
}

console.log(publish ? `\nPublished ${posts.length} posts.` : `\nDry run. Re-run with --publish to write ${posts.length} posts.`)
