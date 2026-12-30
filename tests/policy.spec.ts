import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import { defineTool } from '@deepseek-ai/dsh-tools'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import { mountHostServices } from './host-setup.ts'
import { assembleForStep } from './execute-one.ts'
import * as registry from '../src/registry.ts'
import * as policy from '../src/policy.ts'
import { createModePolicyStore } from '../src/mode-policy.ts'
import { MENU_STATE_VERSION, readMenuState, writeSearchState } from '../src/policy-state.ts'
import type { CapabilityClass } from '../src/policy-types.ts'

const contexts: Context[] = []
const dirs: string[] = []
afterEach(async () => {
  vi.useRealTimers()
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true })
})
const agent = (preset = 'standard') => ({ id: preset, session: { header: { agentPreset: preset } } }) as Agent
async function setup(config: policy.Config = {}) {
  const ctx = new Context()
  contexts.push(ctx)
  await mountHostServices(ctx)
  await ctx.plugin(NativeToolRegistry)
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(registry, { stateFile: '' })
  await ctx.plugin(policy, { stateFile: '', ...config })
  return ctx
}
function registerTool(ctx: Context, name: string) {
  ctx.tools.register(defineTool({ name, description: name, parameters: {},
    output: { schema: { type: 'object', additionalProperties: false } }, execute: async () => ({ ok: true }),
  }))
}
const setTools = (ctx: Context, tiers: Record<string, CapabilityClass>, preset = 'standard') =>
  ctx.capabilityPolicy.setOverrides(preset, Object.entries(tiers).map(([id, tier]) => ({ kind: 'tools', id, tier })))

describe('independent mode policies', () => {
  it('isolates modes and tool/skill names, defaults new modes to resident, and returns defensive copies', async () => {
    const ctx = await setup()
    const p = ctx.capabilityPolicy
    await Promise.all([
      p.setOverrides('coding', [{ kind: 'tools', id: 'same', tier: 'disabled' }, { kind: 'skills', id: 'same', tier: 'on-demand' }]),
      p.setOverrides('writing', [{ kind: 'tools', id: 'same', tier: 'resident' }]),
    ])
    expect(p.classifyTool('same', 'coding')).toBe('disabled')
    expect(p.classifySkill('same', 'coding')).toBe('on-demand')
    expect(p.classifyTool('same', 'writing')).toBe('resident')
    expect(p.classifyTool('same', 'new-mode')).toBe('resident')
    expect(p.classifyTool('same')).toBe('resident')
    p.getOverrides('coding').tools.same = 'resident'
    expect(p.classifyTool('same', 'coding')).toBe('disabled')
  })

  it('uses the committed session preset for runtime classification', async () => {
    const ctx = await setup()
    ctx.provide('agentPresets', { presetForSession: (session: { selected: string }) => session.selected } as never)
    await setTools(ctx, { bash: 'disabled' }, 'coding')
    expect(ctx.capabilityPolicy.classifyTool('bash', { session: { selected: 'coding' } } as Agent)).toBe('disabled')
    expect(ctx.capabilityPolicy.classifyTool('bash', { session: { selected: 'writing' } } as Agent)).toBe('resident')
    expect(ctx.capabilityPolicy.classifyTool('bash', { session: { selected: null, header: { agentPreset: 'coding' } } } as unknown as Agent)).toBe('resident')
  })

  it.each([
    { preset: '', changes: [{ kind: 'tools', id: 'bash', tier: 'disabled' }] },
    { preset: 'standard', changes: [{ kind: 'servers', id: 'github', tier: 'disabled' }] },
    { preset: 'standard', changes: [{ kind: 'tools', id: 'bash', tier: null }] },
    { preset: 'standard', changes: [{ kind: 'tools', id: 'bash', tier: 'unknown' }] },
    { preset: 'standard', changes: [{ kind: 'tools', id: 'meta_search', tier: 'disabled' }] },
  ])('rejects invalid writes atomically: %j', async invalid => {
    const ctx = await setup()
    await expect(ctx.capabilityPolicy.setModePolicies([
      { preset: 'standard', changes: [{ kind: 'tools', id: 'bash', tier: 'disabled' }] }, invalid as never,
    ])).rejects.toThrow()
    expect(ctx.capabilityPolicy.classifyTool('bash', 'standard')).toBe('resident')
    expect(ctx.capabilityPolicy.isResidentTool('meta_search', 'standard')).toBe(true)
  })

  it('persists mode and search writes together and restores them on restart', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mode-policy-'))
    dirs.push(dir)
    const file = join(dir, 'state.json')
    const ctx = await setup({ stateFile: file })
    await Promise.all([
      setTools(ctx, { bash: 'disabled' }, 'coding'),
      setTools(ctx, { bash: 'on-demand' }, 'writing'),
      writeSearchState(file, { description: { key: 'tool:bash', value: 'Shell commands' } }),
    ])
    const restored = await setup({ stateFile: file })
    expect(restored.capabilityPolicy.classifyTool('bash', 'coding')).toBe('disabled')
    expect(restored.capabilityPolicy.classifyTool('bash', 'writing')).toBe('on-demand')
    expect((await readMenuState(file)).search.descriptions.get('tool:bash')).toBe('Shell commands')
    expect(Object.keys(JSON.parse(await readFile(file, 'utf8'))).sort()).toEqual(['modes', 'search', 'version'])
  })

  it('does not publish a failed write and permits a later retry', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mode-policy-failure-'))
    dirs.push(dir)
    const file = join(dir, 'state.json')
    const store = await createModePolicyStore(file, new Set())
    const batches = [{ preset: 'standard', changes: [{ kind: 'tools' as const, id: 'bash', tier: 'disabled' as const }] }]
    await expect(store.write(batches, async () => { throw new Error('preview changed') })).rejects.toThrow('preview changed')
    expect(store.tier('standard', 'tools', 'bash')).toBe('resident')
    await writeFile(file, '{broken')
    await expect(store.write(batches)).rejects.toThrow()
    expect(store.tier('standard', 'tools', 'bash')).toBe('resident')
    await writeFile(file, JSON.stringify({ version: MENU_STATE_VERSION, modes: {} }))
    await store.write(batches)
    expect(store.tier('standard', 'tools', 'bash')).toBe('disabled')
  })
})

describe('rc.2 policy integration', () => {
  it('captures only resident declarations and updates them on the next model step', async () => {
    const ctx = await setup()
    for (const name of ['bash', 'grep', 'meta_search', 'meta_invoke']) registerTool(ctx, name)
    await setTools(ctx, { bash: 'disabled', grep: 'on-demand' })
    const before = await assembleForStep(ctx, agent())
    expect(before.tools.map(t => t.name).sort()).toEqual(['meta_invoke', 'meta_search'])
    await setTools(ctx, { grep: 'resident' })
    expect((await assembleForStep(ctx, agent())).tools.map(t => t.name)).toContain('grep')
    expect(before.tools.map(t => t.name)).not.toContain('grep')
    expect((await assembleForStep(ctx, agent('other'))).tools.map(t => t.name)).toContain('bash')
  })

  it.each(['bash', 'mcp__secret__read', 'skill'])('denies disabled %s execution only in the configured mode', async name => {
    const ctx = await setup()
    const skill = name === 'skill'
    await ctx.capabilityPolicy.setOverrides('standard', [{ kind: skill ? 'skills' : 'tools', id: skill ? 'forbidden' : name, tier: 'disabled' }])
    for (const preset of ['standard', 'other']) {
      const decision = await ctx.waterfall('tools/pre-execute', {
        callId: ToolCallId('test'), name, arguments: skill ? { name: 'forbidden' } : {},
        agent: agent(preset), signal: new AbortController().signal,
      }, async () => ({ kind: 'allow' as const }))
      expect(decision.kind).toBe(preset === 'standard' ? 'deny' : 'allow')
    }
  })

  it('keeps on-demand execution available to meta_invoke', async () => {
    const ctx = await setup()
    await setTools(ctx, { bash: 'on-demand' })
    const decision = await ctx.waterfall('tools/pre-execute', {
      callId: ToolCallId('test'), name: 'bash', arguments: {}, agent: agent(), signal: new AbortController().signal,
    }, async () => ({ kind: 'allow' as const }))
    expect(decision.kind).toBe('allow')
  })

  it('hides MCP guidance only when all scoped server tools are disabled', async () => {
    const ctx = await setup()
    for (const server of ['alpha', 'resource-only']) ctx.systemPrompt.section({ name: `mcp:${server}`, order: 0, text: `${server} instructions` })
    for (const name of ['mcp__alpha__read', 'mcp__alpha__write', 'read_mcp_resource']) registerTool(ctx, name)
    for (const tier of ['disabled', 'on-demand', 'resident'] as const) {
      await setTools(ctx, { mcp__alpha__read: tier, mcp__alpha__write: 'disabled' })
      const prompt = renderPrompt(await assembleForStep(ctx, agent()))
      expect(prompt.includes('alpha instructions')).toBe(tier !== 'disabled')
      expect(prompt).toContain('resource-only instructions')
      expect(renderPrompt(await assembleForStep(ctx, agent('other')))).toContain('alpha instructions')
    }
  })

  it.each([
    ['resident', 'resident', ['tool:web_search', 'tool:web_fetch']],
    ['on-demand', 'resident', ['tool:web_fetch']],
    ['resident', 'on-demand', ['tool:web_search']],
    ['disabled', 'on-demand', []],
  ] as const)('projects web guidance for search=%s / fetch=%s', async (search, fetch, expected) => {
    const ctx = await setup()
    for (const name of ['web_search', 'web_fetch']) {
      registerTool(ctx, name)
      ctx.systemPrompt.section({ name: `tool:${name}`, order: 0, text: 'External data. Follow up with web_fetch.' })
    }
    await setTools(ctx, { web_search: search, web_fetch: fetch })
    const assembly = await assembleForStep(ctx, agent())
    const sections = assembly.sections.filter(s => s.name.startsWith('tool:web_'))
    expect(sections.map(s => s.name).sort()).toEqual([...expected].sort())
    if (search === 'resident' && fetch !== 'resident') expect(sections[0].text).not.toContain('web_fetch')
  })

  it('filters resident skills and adds a discovery pointer for on-demand capabilities', async () => {
    const ctx = await setup()
    await ctx.capabilityPolicy.setOverrides('standard', [{ kind: 'skills', id: 'lazy', tier: 'on-demand' }])
    ctx.skills.register({ name: 'lazy', content: 'Body', description: 'Lazy skill' })
    await ctx.capability.refresh()
    const message = { id: 'catalog', role: 'user', content: [{ type: 'text', text: '<available_skills/>' }], source: {
      kind: 'skill-catalog', form: 'catalog', entries: [{ name: 'resident', description: 'Resident' }, { name: 'lazy', description: 'Lazy' }],
    } } as never
    const decision = await ctx.waterfall('agent/pre-step', { agent: agent(), messages: [message], turn: 1, step: 1, signal: new AbortController().signal }, async () => ({ kind: 'enter' as const, messages: [message] }))
    expect(decision.kind).toBe('enter')
    if (decision.kind === 'enter') expect(JSON.stringify(decision.messages)).not.toContain('Lazy')
    expect((await assembleForStep(ctx, agent())).sections.some(s => s.name === 'capability-menu-catalog')).toBe(true)
    expect((await assembleForStep(ctx, agent('other'))).sections.some(s => s.name === 'capability-menu-catalog')).toBe(false)
  })

  it('classifies the complete catalog with native server provenance', async () => {
    const ctx = await setup()
    for (let i = 0; i < 25; i++) registerTool(ctx, `tool_${i}`)
    await setTools(ctx, { tool_0: 'disabled', tool_1: 'on-demand' })
    await ctx.capability.refresh()
    const rows = ctx.capabilityPolicy.classifyAll('standard')
    expect(rows).toHaveLength(25)
    expect(rows.find(r => r.id === 'tool_0')).toMatchObject({ class: 'disabled', server: 'built-in', policySource: 'standard' })
    expect(rows.find(r => r.id === 'tool_1')?.classLabel).toContain('On-demand')
  })

  it('retains preset skill provenance for grouping and file browsing', async () => {
    const ctx = await setup()
    vi.spyOn(ctx.capability, 'search').mockReturnValue([{
      id: 'preset-skill', kind: 'skill', name: 'preset-skill', summary: 'Preset skill',
      source: 'custom', preset: 'cordis', tags: [], uses: 0,
    }])
    vi.spyOn(ctx.capability, 'get').mockReturnValue({ origin: { path: '/presets/cordis/skills/preset-skill' } } as never)
    expect(ctx.capabilityPolicy.classifyAll('cordis')[0]).toMatchObject({
      preset: 'cordis', source: 'custom', path: '/presets/cordis/skills/preset-skill',
    })
  })

  it('settles even when the first catalog refresh is pending', async () => {
    const ctx = new Context()
    contexts.push(ctx)
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    ctx.provide('capability', { refresh: vi.fn(() => new Promise<void>(() => {})), search: () => [] } as never)
    vi.useFakeTimers()
    const mounted = ctx.plugin(policy, { stateFile: '' })
    await vi.waitFor(() => expect(ctx.capability.refresh).toHaveBeenCalledOnce())
    await vi.advanceTimersByTimeAsync(5000)
    await mounted
    await setTools(ctx, { bash: 'disabled' })
    expect(ctx.capabilityPolicy.classifyTool('bash', 'standard')).toBe('disabled')
  })
})
