import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mergeSearchSettings, readMenuState, writePolicyBatch, writeSearchState } from '../src/policy-state.ts'
import {
  SEARCH_SETTINGS_SCHEMA,
  createSearchSettingsSnapshot,
  parseSearchSettingsSnapshot,
  serializeSearchSettingsSnapshot,
} from '../src/search-settings-snapshot.ts'

const dirs: string[] = []
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))) })
async function stateFile() { const dir = await mkdtemp(join(tmpdir(), 'menu-search-transfer-')); dirs.push(dir); return join(dir, 'state.json') }

describe('global search settings backup', () => {
  it('round-trips all saved descriptions independently of any mode', () => {
    const snapshot = createSearchSettingsSnapshot({ summaryMaxChars: 120, descriptions: {
      'skill:slides': 'Present a topic', 'tool:mcp__web__find': 'Find sources',
    } })
    expect(parseSearchSettingsSnapshot(serializeSearchSettingsSnapshot(snapshot))).toEqual(snapshot)
    expect(snapshot).not.toHaveProperty('mode')
    expect(snapshot).not.toHaveProperty('choices')
  })

  it('rejects a policy file and descriptions beyond the imported limit', () => {
    expect(() => parseSearchSettingsSnapshot(JSON.stringify({ schema: 'dsh-capability-menu/policy', version: 1 }))).toThrow('invalid-schema')
    expect(() => parseSearchSettingsSnapshot(JSON.stringify({
      schema: SEARCH_SETTINGS_SCHEMA, version: 1, summaryMaxChars: 20,
      descriptions: { 'tool:bash': 'x'.repeat(21) },
    }))).toThrow('invalid-description')
  })

  it('merges into the shared file atomically while preserving modes and other descriptions', async () => {
    const file = await stateFile()
    await writePolicyBatch(file, [{ preset: 'coding', changes: [{ kind: 'tools', id: 'bash', tier: 'on-demand' }] }])
    await writeSearchState(file, { description: { key: 'tool:bash', value: 'Existing longer description' } })
    await mergeSearchSettings(file, { summaryMaxChars: 80, descriptions: { 'skill:slides': 'Slides description' } })
    const saved = await readMenuState(file)
    expect(saved.modes.coding.choices.tools.bash).toBe('on-demand')
    expect([...saved.search.descriptions].sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['skill:slides', 'Slides description'],
      ['tool:bash', 'Existing longer description'],
    ])
    const before = await readFile(file, 'utf8')
    await expect(mergeSearchSettings(file, { summaryMaxChars: 20, descriptions: {} })).rejects.toThrow('tool:bash')
    expect(await readFile(file, 'utf8')).toBe(before)
  })
})
