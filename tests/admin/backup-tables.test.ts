import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'fs'
import path from 'path'
import { RESTORE_ORDER } from '@/lib/backup/tenant-tables'

// Checks the hand-maintained backup list against the migrations for the
// ProcureTrack/AssetTrack/NotaryTrack tables: none missing, every foreign key remapped,
// and every parent restored before its children.
const dir = path.resolve(__dirname, '../../supabase/migrations')
const sql = readdirSync(dir).filter((f) => /assettrack|procuretrack|notarytrack/.test(f)).sort()
  .map((f) => readFileSync(path.join(dir, f), 'utf-8')).join('\n')

const tables = [...sql.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)]
  .map(([, name, body]) => ({ name, body }))
  // audit_heads is rebuilt by the audit log's trigger when it is restored.
  .filter((t) => !['vendor_portal_users', 'notarytrack_audit_heads'].includes(t.name))

const position = (name: string) => RESTORE_ORDER.findIndex((t) => t.name === name)

describe('backup table list', () => {
  it('finds the module tables in the migrations', () => {
    expect(tables.length).toBeGreaterThan(20)
  })

  it.each(tables)('$name is backed up with its foreign keys remapped', ({ name, body }) => {
    expect(position(name)).toBeGreaterThanOrEqual(0)
    const config = RESTORE_ORDER[position(name)]
    for (const [, column, parent] of body.matchAll(/^\s+(\w+) uuid[^\n]*references public\.(\w+)\(id\)/gm)) {
      if (column === 'tenant_id') continue
      expect(config.fkColumns?.[column], `${name}.${column}`).toBe(parent)
      if (parent !== 'users' && parent !== name) expect(position(parent), `${parent} before ${name}`).toBeLessThan(position(name))
    }
  })
})
