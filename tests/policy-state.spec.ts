import { describe, expect, it } from 'vitest'
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { migrateLegacySearchState, readMenuState, initializeModePolicies, writeModeChoices, writeSearchState, writeTierState } from '../src/policy-state.ts'
import { writePolicyBatch } from '../src/policy-state.ts'
import { SHARED_POLICY } from '../src/policy-defaults.ts'

describe('unified menu state', () => {
  it('commits shared defaults and multiple independent modes without losing concurrent search writes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-menu-batch-'))
    const file = join(dir, 'state.json')
    await initializeModePolicies(file, {})
    await Promise.all([
      writePolicyBatch(file, [{ preset: SHARED_POLICY, changes: [{ kind: 'skills', id: 'A', tier: 'disabled' }] }, ...['one', 'two'].map(preset => ({ preset, changes: [{ kind: 'skills' as const, id: 'A', tier: 'resident' as const }] }))]),
      writeSearchState(file, { description: { key: 'skill:A', value: 'A summary' } }),
    ])
    await writePolicyBatch(file, [{ preset: 'one', changes: [{ kind: 'skills', id: 'A', tier: null }] }])
    const state = await readMenuState(file)
    expect(state.defaults?.skills.A).toBe('disabled')
    expect(state.modes?.one.inherit?.skills).toEqual(['A'])
    expect(state.modes?.two.choices.skills.A).toBe('resident')
    expect(state.search.descriptions.get('skill:A')).toBe('A summary')
    const before = await readFile(file, 'utf8')
    await expect(writePolicyBatch(file, [{ preset: 'two', changes: [{ kind: 'skills', id: 'A', tier: 'disabled' }] }, { preset: 'bad', changes: [{ kind: 'servers', id: 'server', tier: 'disabled' }] }])).rejects.toThrow()
    expect(await readFile(file, 'utf8')).toBe(before)
  })
  it('merges concurrent mode choices without clobbering other modes or search', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-menu-modes-'))
    const file = join(dir, 'state.json')
    await writeFile(file, JSON.stringify({ version: 2, tools: { bash: 'disabled' }, skills: {}, search: { descriptions: { 'tool:bash': 'Shell' } } }))
    await initializeModePolicies(file, {})
    await Promise.all([
      writeModeChoices(file, 'coding', [{ kind: 'tools', id: 'bash', tier: 'resident' }]),
      writeModeChoices(file, 'coding', [{ kind: 'skills', id: 'slides', tier: 'disabled' }]),
      writeModeChoices(file, 'writing', [{ kind: 'tools', id: 'bash', tier: 'on-demand' }]),
      writeSearchState(file, { summaryMaxChars: 200 }),
    ])
    // Another process attempting migration must not replace committed modes.
    await initializeModePolicies(file, {})
    const state = await readMenuState(file)
    expect(state.modes?.coding.choices.tools.bash).toBe('resident')
    expect(state.modes?.coding.choices.skills.slides).toBe('disabled')
    expect(state.modes?.writing.choices.tools.bash).toBe('on-demand')
    expect(state.search.descriptions.get('tool:bash')).toBe('Shell')
    expect(state.search.summaryMaxChars).toBe(200)
  })
  it('migrates legacy search choices without losing tier choices', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-menu-state-'))
    const stateFile = join(dir, 'capability-menu-policy.json')
    const legacyFile = join(dir, 'capability-menu-search-metadata.json')
    await writeFile(stateFile, JSON.stringify({ version: 1, tools: { bash: 'resident' }, skills: { slides: 'on-demand' } }))
    await writeFile(legacyFile, JSON.stringify({
      _settings: { summaryMaxChars: 180 },
      'skill:slides': { description: 'Make presentation slides' },
    }))

    expect(await migrateLegacySearchState(stateFile, legacyFile)).toBe(true)
    const state = await readMenuState(stateFile)
    expect(state.tiers.tool.get('bash')).toBe('resident')
    expect(state.tiers.skill.get('slides')).toBe('on-demand')
    expect(state.search.summaryMaxChars).toBe(180)
    expect(state.search.descriptions.get('skill:slides')).toBe('Make presentation slides')
    expect(JSON.parse(await readFile(stateFile, 'utf8')).version).toBe(3)
    const backup = (await readdir(dir)).find(name => name.startsWith('capability-menu-search-metadata.json.migrated-'))
    expect(backup).toBeDefined()
    expect(await readFile(join(dir, backup!), 'utf8')).toContain('Make presentation slides')

    await writeSearchState(stateFile, { description: { key: 'skill:slides', value: 'New description' } })
    expect(await migrateLegacySearchState(stateFile, legacyFile)).toBe(false)
    expect((await readMenuState(stateFile)).search.descriptions.get('skill:slides')).toBe('New description')
  })

  it('preserves both sections when policy and search write together', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-menu-state-'))
    const stateFile = join(dir, 'capability-menu-policy.json')
    await Promise.all([
      writeTierState(stateFile, { tool: new Map([['bash', 'on-demand']]), skill: new Map() }),
      writeSearchState(stateFile, { description: { key: 'tool:bash', value: 'Run a command' } }),
      writeSearchState(stateFile, { summaryMaxChars: 120 }),
    ])

    const state = await readMenuState(stateFile)
    expect(state.tiers.tool.get('bash')).toBe('on-demand')
    expect(state.search.descriptions.get('tool:bash')).toBe('Run a command')
    expect(state.search.summaryMaxChars).toBe(120)
  })

  it('imports legacy search choices after a tier edit upgraded the state file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-menu-state-'))
    const stateFile = join(dir, 'capability-menu-policy.json')
    const legacyFile = join(dir, 'capability-menu-search-metadata.json')
    await writeFile(stateFile, JSON.stringify({ version: 1, tools: {}, skills: {} }))
    await writeFile(legacyFile, JSON.stringify({
      _settings: { summaryMaxChars: 160 },
      'tool:bash': { description: 'Run commands' },
    }))
    await writeTierState(stateFile, { tool: new Map([['bash', 'on-demand']]), skill: new Map() })

    expect(await migrateLegacySearchState(stateFile, legacyFile)).toBe(true)
    const state = await readMenuState(stateFile)
    expect(state.tiers.tool.get('bash')).toBe('on-demand')
    expect(state.search.summaryMaxChars).toBe(160)
    expect(state.search.descriptions.get('tool:bash')).toBe('Run commands')
  })
})
