import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MENU_STATE_VERSION, readMenuState, writePolicyBatch, writeSearchState } from '../src/policy-state.ts'

const dirs: string[] = []
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }) })
async function file() { const dir = await mkdtemp(join(tmpdir(), 'menu-state-')); dirs.push(dir); return join(dir, 'state.json') }

describe('current menu state', () => {
  it('preserves concurrent edits across modes, capabilities and search settings', async () => {
    const path = await file()
    await Promise.all([
      writePolicyBatch(path, [{ preset: 'coding', changes: [{ kind: 'tools', id: 'bash', tier: 'disabled' }] }]),
      writePolicyBatch(path, [{ preset: 'coding', changes: [{ kind: 'skills', id: 'slides', tier: 'on-demand' }] }]),
      writePolicyBatch(path, [{ preset: 'writing', changes: [{ kind: 'tools', id: 'bash', tier: 'resident' }] }]),
      writeSearchState(path, { description: { key: 'tool:bash', value: 'Run commands' } }),
      writeSearchState(path, { summaryMaxChars: 120 }),
    ])
    const state = await readMenuState(path)
    expect(state.modes.coding.choices).toEqual({ tools: { bash: 'disabled' }, skills: { slides: 'on-demand' } })
    expect(state.modes.writing.choices.tools.bash).toBe('resident')
    expect(state.search.descriptions.get('tool:bash')).toBe('Run commands')
    expect(state.search.summaryMaxChars).toBe(120)
    expect(JSON.parse(await readFile(path, 'utf8')).version).toBe(MENU_STATE_VERSION)
  })

  it('rejects an entire multi-mode transaction if any choice is invalid', async () => {
    const path = await file()
    await writeSearchState(path, { summaryMaxChars: 120 })
    const before = await readFile(path, 'utf8')
    await expect(writePolicyBatch(path, [
      { preset: 'one', changes: [{ kind: 'tools', id: 'bash', tier: 'disabled' }] },
      { preset: 'two', changes: [{ kind: 'servers', id: 'github', tier: 'disabled' }] } as never,
    ])).rejects.toThrow()
    expect(await readFile(path, 'utf8')).toBe(before)
  })

  it.each([1, 2, 3, 4, 5, 6, 8])('rejects unsupported version %i without changing the file', async version => {
    const path = await file()
    const original = JSON.stringify({ version, modes: {}, search: {} })
    await writeFile(path, original)
    await expect(readMenuState(path)).rejects.toThrow('Unsupported menu state version')
    await expect(writeSearchState(path, { summaryMaxChars: 200 })).rejects.toThrow()
    expect(await readFile(path, 'utf8')).toBe(original)
  })

  it('rejects removed rule/default fields instead of silently changing their meaning', async () => {
    const path = await file()
    await writeFile(path, JSON.stringify({ version: MENU_STATE_VERSION, modes: { coding: { tools: { disabled: ['*'] }, choices: { tools: {}, skills: {} } } } }))
    await expect(readMenuState(path)).rejects.toThrow('Unknown menu state field')
  })

  it('treats prototype-like mode and capability names as ordinary data', async () => {
    const path = await file()
    await writePolicyBatch(path, [{ preset: '__proto__', changes: [{ kind: 'tools', id: 'constructor', tier: 'disabled' }, { kind: 'skills', id: '__proto__', tier: 'on-demand' }] }])
    const { choices } = (await readMenuState(path)).modes.__proto__
    expect(Object.keys(choices.tools)).toEqual(['constructor'])
    expect(Object.getOwnPropertyDescriptor(choices.skills, '__proto__')?.value).toBe('on-demand')
  })

  it('enforces search limits without losing the last saved value', async () => {
    const path = await file()
    await writeSearchState(path, { description: { key: 'tool:bash', value: 'x'.repeat(40) } })
    await expect(writeSearchState(path, { summaryMaxChars: 20 })).rejects.toThrow()
    expect((await readMenuState(path)).search.descriptions.get('tool:bash')).toHaveLength(40)
    await writeSearchState(path, { description: { key: 'tool:bash' } })
    expect((await readMenuState(path)).search.descriptions.size).toBe(0)
  })
})
