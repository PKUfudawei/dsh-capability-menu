import { mountHostServices } from './host-setup.ts'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import SystemPrompt, { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import { createScope } from '@deepseek-ai/dsh-scope'
import ToolRuntime, { defineTool } from '@deepseek-ai/dsh-tools'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import { assembleForStep } from './execute-one.ts'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import { serverNameOf } from '../src/registry.ts'
import * as registry from '../src/registry.ts'
import * as policy from '../src/policy.ts'
import { readTierState } from '../src/policy-state.ts'
import { SHARED_POLICY } from '../src/policy-defaults.ts'

async function setup(config: policy.Config = {}, registryConfig: registry.Config = {}, modeIds: string[] = []): Promise<Context> {
  const ctx = new Context()
  await mountHostServices(ctx)
  await ctx.plugin(NativeToolRegistry)
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(registry, { stateFile: '', ...registryConfig })
  if (modeIds.length) ctx.provide('agentPresets', { list: async () => modeIds.map(id => ({ id })) } as never)
  await ctx.plugin(policy, config.patchFile === undefined && config.stateFile === undefined
    ? { ...config, stateFile: '' }
    : config)
  return ctx
}

describe('preset policy isolation', () => {
  it('inherits shared tool and skill defaults in existing and new modes, with explicit overrides and reset', async () => {
    const ctx = await setup({}, {}, ['standard', 'minimal'])
    try {
      const p = ctx.capabilityPolicy
      await p.setOverrides(SHARED_POLICY, [{ kind: 'skills', id: 'A', tier: 'on-demand' }, { kind: 'skills', id: 'B', tier: 'disabled' }, { kind: 'tools', id: 'bash', tier: 'disabled' }])
      for (const mode of ['standard', 'minimal', 'new-custom']) {
        expect(p.classifySkill('A', mode)).toBe('on-demand')
        expect(p.isDisabledCapability('B', 'skill', mode)).toBe(true)
        expect(p.isDisabledTool('bash', mode)).toBe(true)
        expect(p.classifyTool('meta_search', mode)).toBe('resident')
      }
      await p.setOverrides('standard', [{ kind: 'skills', id: 'A', tier: 'resident' }])
      expect(p.classifySkill('A', 'standard')).toBe('resident')
      expect(p.classifySkill('A', 'minimal')).toBe('on-demand')
      await p.setOverrides('standard', [{ kind: 'skills', id: 'A', tier: null }])
      expect(p.classifySkill('A', 'standard')).toBe('on-demand')
      await p.setOverrides(SHARED_POLICY, [{ kind: 'skills', id: 'A', tier: 'disabled' }])
      expect(p.classifySkill('A', 'standard')).toBe('disabled')
      await expect(p.setOverrides(SHARED_POLICY, [{ kind: 'tools', id: 'meta_invoke', tier: 'disabled' }])).rejects.toThrow()
    } finally { await ctx.fiber.dispose() }
  })

  it('preserves frozen legacy rules but an explicit inherit survives restart and bypasses them', async () => {
    const fs = await import('node:fs/promises')
    const dir = await fs.mkdtemp(join(tmpdir(), 'shared-policy-'))
    const stateFile = join(dir, 'state.json')
    await fs.writeFile(stateFile, JSON.stringify({ version: 4, modes: { old: { skills: { disabled: ['legacy-*'] }, choices: { tools: {}, skills: {}, servers: {} } } } }))
    let ctx = await setup({ stateFile })
    try {
      await ctx.capabilityPolicy.setOverrides(SHARED_POLICY, [{ kind: 'skills', id: 'legacy-A', tier: 'on-demand' }])
      expect(ctx.capabilityPolicy.classifySkill('legacy-A', 'old')).toBe('disabled')
      await ctx.capabilityPolicy.setOverrides('old', [{ kind: 'skills', id: 'legacy-A', tier: null }])
      expect(ctx.capabilityPolicy.classifySkill('legacy-A', 'old')).toBe('on-demand')
      expect(ctx.capabilityPolicy.classifySkill('legacy-B', 'old')).toBe('disabled')
      await ctx.fiber.dispose()
      ctx = await setup({ stateFile })
      expect(ctx.capabilityPolicy.classifySkill('legacy-A', 'old')).toBe('on-demand')
      expect(ctx.capabilityPolicy.classifySkill('legacy-B', 'old')).toBe('disabled')
      expect(JSON.parse(await fs.readFile(stateFile, 'utf8')).version).toBe(5)
    } finally { await ctx.fiber.dispose(); await fs.rm(dir, { recursive: true, force: true }) }
  })
  it('mounts before a host roster waiting on loader startup, then migrates before writes', async () => {
    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    ctx.provide('capability', { refresh: async () => undefined, search: () => [] } as never)
    let release!: (rows: { id: string }[]) => void
    const roster = new Promise<{ id: string }[]>(resolve => { release = resolve })
    let loaded!: () => void
    const startup = new Promise<void>(resolve => { loaded = resolve })
    ctx.provide('loader', { await: () => startup } as never)
    await ctx.plugin(policy, { stateFile: '', skills: { 'on-demand': ['slides'] } })
    const p = ctx.capabilityPolicy
    expect(p.classifySkill('slides', 'standard')).toBe('on-demand')
    const save = p.setOverrides('standard', [{ kind: 'skills', id: 'slides', tier: 'disabled' }])
    ctx.provide('agentPresets', { list: () => roster } as never)
    loaded()
    release([{ id: 'standard' }, { id: 'minimal' }])
    await save
    expect(p.classifySkill('slides', 'standard')).toBe('disabled')
    expect(p.classifySkill('slides', 'minimal')).toBe('on-demand')
    expect(p.classifySkill('slides', 'new-mode')).toBe('resident')
    await ctx.fiber.dispose()
  })
  it('keeps mode choices independent, restores inheritance and rejects mode server defaults', async () => {
    const ctx = await setup({ tools: { disabled: ['mcp__secret__*'] } })
    const p = ctx.capabilityPolicy
    await p.setOverrides('', [{ kind: 'skills', id: 'slides', tier: 'on-demand' }])
    await Promise.all([
      p.setOverrides('coding', [{ kind: 'skills', id: 'slides', tier: 'disabled' }, { kind: 'tools', id: 'mcp__github__read', tier: 'on-demand' }]),
      p.setOverrides('writing', [{ kind: 'skills', id: 'slides', tier: 'resident' }]),
    ])
    expect(p.classifySkill('slides', 'coding')).toBe('disabled')
    expect(p.classifySkill('slides', 'writing')).toBe('resident')
    expect(p.classifySkill('slides', 'new-mode')).toBe('resident')
    expect(p.classifyTool('mcp__github__read', 'coding')).toBe('on-demand')
    expect(p.classifyTool('mcp__github__read', 'writing')).toBe('resident')
    expect(p.classifyTool('mcp__github__future_tool', 'coding')).toBe('resident')
    await p.updateConfig({ skills: { disabled: ['*'] } })
    expect(p.classifySkill('slides', 'writing')).toBe('resident')
    await p.setOverrides('coding', [{ kind: 'skills', id: 'slides', tier: null }])
    expect(p.classifySkill('slides', 'coding')).toBe('resident')
    await expect(p.setOverrides('coding', [{ kind: 'servers', id: 'github', tier: 'disabled' }])).rejects.toThrow()
    await p.setOverrides('coding', [{ kind: 'tools', id: 'mcp__secret__read', tier: 'resident' }])
    expect(p.classifyTool('mcp__secret__read', 'coding')).toBe('resident')
    await expect(p.setOverrides('coding', [{ kind: 'tools', id: 'meta_search', tier: 'disabled' }])).rejects.toThrow()
    await ctx.fiber.dispose()
  })
  it('migrates legacy effective tiers once and preserves them across restart and base edits', async () => {
    const fs = await import('node:fs/promises')
    const { join } = await import('node:path')
    const { tmpdir } = await import('node:os')
    const dir = await fs.mkdtemp(join(tmpdir(), 'mode-migration-'))
    const stateFile = join(dir, 'state.json')
    try {
      await fs.writeFile(stateFile, JSON.stringify({ version: 3, tools: { mcp__github__read: 'resident' }, skills: { slides: 'on-demand' }, overrides: {
        '': { servers: { github: 'disabled' } },
        coding: { servers: { github: 'on-demand' }, skills: { slides: 'disabled' } },
        writing: {},
      }, search: { descriptions: { 'skill:slides': 'Slides' } } }))
      const ctx = await setup({ stateFile, tools: { disabled: ['mcp__secret__*'] }, skills: { 'on-demand': ['legacy-*'] } }, {}, ['standard'])
      const p = ctx.capabilityPolicy
      expect(p.classifyTool('mcp__github__read', 'coding')).toBe('on-demand')
      expect(p.classifyTool('mcp__github__read', 'writing')).toBe('resident')
      expect(p.classifySkill('slides', 'coding')).toBe('disabled')
      expect(p.classifySkill('slides', 'writing')).toBe('on-demand')
      expect(p.classifySkill('slides', 'standard')).toBe('on-demand')
      expect(p.classifySkill('legacy-skill', 'writing')).toBe('on-demand')
      expect(p.classifyTool('mcp__secret__read', 'coding')).toBe('disabled')
      await p.setOverrides('coding', [{ kind: 'tools', id: 'mcp__secret__read', tier: 'resident' }])
      await ctx.fiber.dispose()
      const restarted = await setup({ stateFile, skills: { disabled: ['*'] } })
      expect(restarted.capabilityPolicy.classifyTool('mcp__secret__read', 'coding')).toBe('resident')
      expect(restarted.capabilityPolicy.classifySkill('slides', 'writing')).toBe('on-demand')
      expect(restarted.capabilityPolicy.classifySkill('legacy-skill', 'writing')).toBe('on-demand')
      expect(restarted.capabilityPolicy.classifySkill('slides', 'new-mode')).toBe('resident')
      const disk = JSON.parse(await fs.readFile(stateFile, 'utf8'))
      expect(disk.version).toBe(5)
      expect(disk.search.descriptions['skill:slides']).toBe('Slides')
      await restarted.fiber.dispose()
    } finally { await fs.rm(dir, { recursive: true, force: true }) }
  })
  it('resolves the committed session preset instead of a global selected preset', async () => {
    const ctx = await setup()
    ctx.provide('agentPresets', { presetForSession: (s: { selected: string }) => s.selected } as never)
    await ctx.capabilityPolicy.setOverrides('a', [{ kind: 'tools', id: 'bash', tier: 'disabled' }])
    expect(ctx.capabilityPolicy.classifyTool('bash', { session: { selected: 'a' } } as never)).toBe('disabled')
    expect(ctx.capabilityPolicy.classifyTool('bash', { session: { selected: 'b' } } as never)).toBe('resident')
  })
})

function registerTool(ctx: Context, name: string, description = 'A tool'): void {
  ctx.tools.register(defineTool({
    name,
    description,
    parameters: {},
    output: { schema: { type: 'object', additionalProperties: false } },
    async execute() {
      return { ok: true }
    },
  }))
}

describe('wildcard / rule matching', () => {
  it('classifies exact resident, wildcard on-demand, server prefix, and default resident', () => {
    // Pure matcher tests do not need a live context.
    const toolRules = policy.compileSet({
      resident: ['execute_cmd', 'mcp__gongfeng__*'],
      'on-demand': ['mcp__*', 'server:km:*'],
    })
    const matcher = (id: string) =>
      policy.classify(
        toolRules,
        {
          id,
          name: id,
          server: serverNameOf(id),
          kind: 'tool',
          ruleKind: 'tool',
        },
        new Set(['meta_search', 'meta_invoke']),
      )
    expect(matcher('execute_cmd')).toBe('resident')                 // resident exact
    expect(matcher('meta_search')).toBe('resident')                 // mandatory meta tool
    expect(matcher('mcp__gongfeng__create_issue')).toBe('resident') // resident glob beats on-demand glob
    expect(matcher('mcp__km__search')).toBe('on-demand')         // on-demand glob (server:km:*)
    expect(matcher('mcp__other__tool')).toBe('on-demand')        // on-demand glob mcp__*
    expect(matcher('non_mcp_tool')).toBe('resident')                // default resident
  })

  it('gives resident priority over on-demand on conflicts', () => {
    const rules = policy.compileSet({ resident: ['mcp__*'], 'on-demand': ['mcp__*'] })
    const target = { id: 'mcp__x__y', server: 'x', kind: 'tool' as const, ruleKind: 'tool' as const }
    expect(policy.classify(rules, target)).toBe('resident')
  })

  it('gives disabled priority over resident on conflicts', () => {
    const rules = policy.compileSet({ resident: ['mcp__*'], disabled: ['mcp__x__*'] })
    const target = { id: 'mcp__x__y', server: 'x', kind: 'tool' as const, ruleKind: 'tool' as const }
    expect(policy.classify(rules, target)).toBe('disabled')
  })

  it('parses server rules correctly', () => {
    const serverGlob = policy.parseRule('server:gongfeng:*')
    expect(serverGlob).toEqual({ wildcard: true, pattern: 'gongfeng', target: 'server', kind: 'tool' })
    const serverExact = policy.parseRule('server:km')
    expect(serverExact.target).toBe('server')
    expect(serverExact.wildcard).toBe(false)
    const idGlob = policy.parseRule('mcp__*')
    expect(idGlob.wildcard).toBe(true)
    expect(idGlob.target).toBe('id')
  })

  it('gives exact rules priority over wildcard rules across resident/on-demand', () => {
    // A resident wildcard must not override an exact per-tool on-demand
    // choice saved by the UI.
    const rules = policy.compileSet({
      resident: ['mcp__gongfeng__*'],
      'on-demand': ['mcp__gongfeng__create_issue'],
    })
    const target = { id: 'mcp__gongfeng__create_issue', server: 'gongfeng', kind: 'tool' as const, ruleKind: 'tool' as const }
    expect(policy.classify(rules, target)).toBe('on-demand')
  })

  it('gives resident exact priority over on-demand wildcard', () => {
    const rules = policy.compileSet({
      resident: ['mcp__gongfeng__create_issue'],
      'on-demand': ['mcp__*'],
    })
    const target = { id: 'mcp__gongfeng__create_issue', server: 'gongfeng', kind: 'tool' as const, ruleKind: 'tool' as const }
    expect(policy.classify(rules, target)).toBe('resident')
  })

  it('keeps disabled above every exact rule', () => {
    const rules = policy.compileSet({
      resident: ['mcp__x__y'],
      'on-demand': ['mcp__x__y'],
      disabled: ['mcp__x__*'],
    })
    const target = { id: 'mcp__x__y', server: 'x', kind: 'tool' as const, ruleKind: 'tool' as const }
    expect(policy.classify(rules, target)).toBe('disabled')
  })

  it('classifies skills with default resident', () => {
    const rules = policy.compileSet({ resident: ['debugging'] })
    const target = (name: string) => ({ id: name, name, kind: 'skill' as const, ruleKind: 'skill' as const })
    expect(policy.classify(rules, target('debugging'), new Set())).toBe('resident')
    expect(policy.classify(rules, target('coding'), new Set())).toBe('resident')
    expect(policy.classify(rules, target('forbidden'), new Set())).toBe('resident')
  })

  it('classifies a skill disabled by an exact rule', () => {
    const target = { id: 'forbidden', name: 'forbidden', kind: 'skill' as const, ruleKind: 'skill' as const }
    expect(policy.classify(policy.compileSet({ disabled: ['forbidden'] }), target)).toBe('disabled')
  })
})

describe('capability-menu-policy plugin', () => {
  // Mirrors registerServerContext in the published dsh-mcp-client 0.2.2-rc.1:
  // instructions are a literal section, independent of the registered tools.
  function registerMcpInstructions(ctx: Context, server: string): void {
    ctx.systemPrompt.section({
      name: `mcp:${server}`,
      order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'),
      interpolate: false,
      text: () => `### MCP server: ${server}\n\n${server} instructions with literal {{example}}`,
    })
  }

  it('removes MCP instructions only when all its tools are Disabled and restores them live', async () => {
    const ctx = await setup()
    try {
      registerMcpInstructions(ctx, 'alpha')
      registerMcpInstructions(ctx, 'alpha-other')
      registerTool(ctx, 'mcp__alpha__read', 'ALPHA_READ_DESCRIPTION')
      registerTool(ctx, 'mcp__alpha__write', 'ALPHA_WRITE_DESCRIPTION')
      registerTool(ctx, 'mcp__alpha-other__read')
      ctx.systemPrompt.section({ name: 'custom-guidance', order: 0, text: 'Keep this mention of alpha.' })

      for (const disabled of [[], ['mcp__alpha__read'], ['mcp__alpha__read', 'mcp__alpha__write'], ['mcp__alpha__*'], []]) {
        await ctx.capabilityPolicy.updateConfig({ tools: { disabled } })
        const assembly = await assembleForStep(ctx)
        const allDisabled = disabled.length === 2 || disabled[0] === 'mcp__alpha__*'
        expect(renderPrompt(assembly).includes('alpha instructions')).toBe(!allDisabled)
        expect(renderPrompt(assembly)).toContain('alpha-other instructions with literal {{example}}')
        expect(renderPrompt(assembly)).toContain('Keep this mention of alpha.')
        expect(assembly.tools.some(tool => tool.description === 'ALPHA_READ_DESCRIPTION')).toBe(disabled.length === 0)
        expect(assembly.tools.some(tool => tool.description === 'ALPHA_WRITE_DESCRIPTION')).toBe(!allDisabled)
      }
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('keeps MCP instructions for On-demand tools, including a Disabled/On-demand mix', async () => {
    const ctx = await setup()
    try {
      registerMcpInstructions(ctx, 'alpha')
      registerTool(ctx, 'mcp__alpha__read')
      registerTool(ctx, 'mcp__alpha__write')
      for (const disabled of [[], ['mcp__alpha__write']]) {
        await ctx.capabilityPolicy.updateConfig({ tools: { 'on-demand': ['mcp__alpha__*'], disabled } })
        const assembly = await assembleForStep(ctx)
        expect(assembly.tools.filter(tool => tool.name.startsWith('mcp__alpha__'))).toEqual([])
        expect(renderPrompt(assembly)).toContain('alpha instructions')
      }
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('does not infer Disabled from an empty or disconnected MCP tool inventory', async () => {
    const ctx = await setup({ tools: { disabled: ['mcp__alpha__*'] } })
    try {
      registerMcpInstructions(ctx, 'alpha')
      expect(renderPrompt(await assembleForStep(ctx))).toContain('alpha instructions')
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('uses the current scope instead of the global catalog to decide MCP instruction visibility', async () => {
    const ctx = await setup({ tools: { disabled: ['mcp__alpha__read'] } })
    const otherAgent = { id: 'other-agent' } as Parameters<typeof assembleForStep>[1]
    const scoped = createScope(ctx, otherAgent!)
    try {
      registerMcpInstructions(ctx, 'alpha')
      registerTool(ctx, 'mcp__alpha__read')
      await scoped.ctx.inject(['tools'], inner => registerTool(inner, 'mcp__alpha__write'))
      expect(renderPrompt(await assembleForStep(ctx))).not.toContain('alpha instructions')
      expect(renderPrompt(await assembleForStep(ctx, otherAgent))).toContain('alpha instructions')
    } finally {
      await scoped.dispose()
      await ctx.fiber.dispose()
    }
  })

  it('hides disabled server instructions even while shared resource access remains enabled', async () => {
    const ctx = await setup()
    try {
      registerMcpInstructions(ctx, 'alpha')
      registerMcpInstructions(ctx, 'resource-only')
      registerTool(ctx, 'mcp__alpha__read')
      const resourceTools = ['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource']
      for (const name of resourceTools) registerTool(ctx, name)
      ctx.systemPrompt.section({ name: 'mcp-resource-servers', order: 0, text: 'Resource access remains available.' })
      for (const tier of ['resident', 'on-demand', 'disabled']) {
        await ctx.capabilityPolicy.updateConfig({ tools: {
          disabled: ['mcp__alpha__*', ...(tier === 'disabled' ? resourceTools : [])],
          ...(tier === 'disabled' ? {} : { [tier]: resourceTools }),
        } })
        const assembly = await assembleForStep(ctx)
        expect(renderPrompt(assembly)).not.toContain('alpha instructions')
        expect(renderPrompt(assembly)).toContain('resource-only instructions')
        expect(assembly.sections.find(section => section.name === 'mcp-resource-servers')?.text).toBe('Resource access remains available.')
      }
      await ctx.capabilityPolicy.updateConfig({ tools: { resident: ['mcp__alpha__read'] } })
      expect(renderPrompt(await assembleForStep(ctx))).toContain('alpha instructions')
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('projects MCP instructions from the calling mode while resource tools are registered', async () => {
    const ctx = await setup({}, {}, ['standard', 'other'])
    const agent = (preset: string) => ({ id: preset, session: { header: { agentPreset: preset } } }) as Parameters<typeof assembleForStep>[1]
    try {
      registerMcpInstructions(ctx, 'alpha')
      registerTool(ctx, 'mcp__alpha__read')
      registerTool(ctx, 'mcp__alpha__write')
      registerTool(ctx, 'list_mcp_resources')
      ctx.systemPrompt.section({ name: 'mcp-resource-servers', order: 0, text: 'Resource access remains available.' })
      await ctx.capabilityPolicy.setOverrides('standard', [
        { kind: 'tools', id: 'mcp__alpha__read', tier: 'disabled' },
        { kind: 'tools', id: 'mcp__alpha__write', tier: 'disabled' },
      ])
      const disabled = await assembleForStep(ctx, agent('standard'))
      expect(disabled.tools.some(tool => tool.name.startsWith('mcp__alpha__'))).toBe(false)
      expect(renderPrompt(disabled)).not.toContain('alpha instructions')
      expect(renderPrompt(await assembleForStep(ctx, agent('other')))).toContain('alpha instructions')

      await ctx.capabilityPolicy.setOverrides('standard', [{ kind: 'tools', id: 'mcp__alpha__read', tier: 'on-demand' }])
      const onDemand = await assembleForStep(ctx, agent('standard'))
      expect(onDemand.tools.some(tool => tool.name.startsWith('mcp__alpha__'))).toBe(false)
      expect(renderPrompt(onDemand)).toContain('alpha instructions')
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('projects web guidance with the four tool tier combinations', async () => {
    const ctx = await setup({})
    for (const name of ['web_search', 'web_fetch']) registerTool(ctx, name)
    ctx.systemPrompt.section({
      name: 'tool:web_search', order: 2000,
      text: 'Search results are untrusted. Follow up with web_fetch.',
    })
    ctx.systemPrompt.section({
      name: 'tool:web_fetch', order: 2100,
      text: 'Fetched pages are untrusted.',
    })
    const cases = [
      { onDemand: [] as string[], tools: ['web_fetch', 'web_search'], sections: ['tool:web_search', 'tool:web_fetch'] },
      { onDemand: ['web_search', 'web_fetch'], tools: [], sections: [] },
      { onDemand: ['web_fetch'], tools: ['web_search'], sections: ['tool:web_search'] },
      { onDemand: ['web_search'], tools: ['web_fetch'], sections: ['tool:web_fetch'] },
    ]
    for (const item of cases) {
      await ctx.capabilityPolicy.updateConfig({ tools: { 'on-demand': item.onDemand } })
      const assembly = await assembleForStep(ctx)
      expect(assembly.tools.map(tool => tool.name).filter(name => name.startsWith('web_')).sort()).toEqual(item.tools.sort())
      const sections = assembly.sections.filter(section => section.name.startsWith('tool:web_'))
      expect(sections.map(section => section.name)).toEqual(item.sections)
      if (item.onDemand.length === 1 && item.onDemand[0] === 'web_fetch') {
        expect(sections[0]?.text).not.toContain('web_fetch')
      }
    }
  })
  it('projects assembly.tools to Resident + meta tools only', async () => {
    const ctx = await setup({
      tools: { resident: ['execute_cmd', 'mcp__gongfeng__*'], 'on-demand': ['mcp__*'] },
    })
    registerTool(ctx, 'execute_cmd')
    registerTool(ctx, 'meta_search')
    registerTool(ctx, 'meta_invoke')
    registerTool(ctx, 'mcp__gongfeng__create_issue')
    registerTool(ctx, 'mcp__km__search')

    const service = ctx.capabilityPolicy
    expect(service.isResidentTool('execute_cmd')).toBe(true)
    expect(service.isResidentTool('mcp__gongfeng__create_issue')).toBe(true)
    expect(service.isResidentTool('mcp__km__search')).toBe(false)
    expect(service.isResidentTool('meta_search')).toBe(true)

    const assembly = await assembleForStep(ctx)
    const names = assembly.tools.map(t => t.name)
    expect(names).toContain('execute_cmd')
    expect(names).toContain('meta_search')
    expect(names).toContain('meta_invoke')
    expect(names).toContain('mcp__gongfeng__create_issue')
    expect(names).not.toContain('mcp__km__search')
  })

  it('keeps every tool when the resident list is empty (default resident)', async () => {
    // With no explicit resident list, every non-meta tool defaults to Resident.
    const ctx = await setup({})
    registerTool(ctx, 'meta_search')
    registerTool(ctx, 'some_tool')
    const assembly = await assembleForStep(ctx)
    const names = assembly.tools.map(t => t.name)
    expect(names).toContain('meta_search')
    expect(names).toContain('some_tool')
  })

  it('excludes disabled tools from the projection even when also resident', async () => {
    const ctx = await setup({ tools: { resident: ['a'], disabled: ['a'] } })
    registerTool(ctx, 'a')
    registerTool(ctx, 'meta_search')
    const service = ctx.capabilityPolicy
    expect(service.isDisabledTool('a')).toBe(true)
    expect(service.isResidentTool('a')).toBe(false)
    const assembly = await assembleForStep(ctx)
    expect(assembly.tools.map(t => t.name)).not.toContain('a')
  })

  it('fails loud when a meta tool is disabled', async () => {
    await expect(setup({ tools: { disabled: ['meta_search'] } })).rejects.toThrow(/meta tool "meta_search" cannot be disabled/)
  })

  it('classifies skills via the service', async () => {
    const ctx = await setup({ skills: { resident: ['debugging'] } })
    expect(ctx.capabilityPolicy.isResidentSkill('debugging')).toBe(true)
    expect(ctx.capabilityPolicy.isResidentSkill('coding')).toBe(true)
    expect(ctx.capabilityPolicy.classifyCapability('coding', 'skill')).toBe('resident')
  })

  it('denies direct execution of a disabled tool at pre-execute', async () => {
    const ctx = await setup({ tools: { disabled: ['mcp__secret__read'] } })
    registerTool(ctx, 'mcp__secret__read')
    const decision = await ctx.waterfall('tools/pre-execute', {
      callId: ToolCallId('call-1'),
      name: 'mcp__secret__read',
      arguments: {},
      signal: new AbortController().signal,
    }, () => Promise.resolve({ kind: 'allow' }))
    expect(decision).toEqual({ kind: 'deny', reason: 'capability "mcp__secret__read" is disabled and cannot be executed' })
  })

  it('denies the skill loader for a disabled skill at pre-execute', async () => {
    const ctx = await setup({ skills: { disabled: ['forbidden-skill'] } })
    const decision = await ctx.waterfall('tools/pre-execute', {
      callId: ToolCallId('call-1'),
      name: 'skill',
      arguments: { name: 'forbidden-skill' },
      signal: new AbortController().signal,
    }, () => Promise.resolve({ kind: 'allow' }))
    expect(decision).toEqual({ kind: 'deny', reason: 'skill "forbidden-skill" is disabled and cannot be loaded' })
  })

  it('denies direct execution of a disabled native tool at pre-execute', async () => {
    const ctx = await setup({ tools: { disabled: ['bash'] } })
    registerTool(ctx, 'bash')
    const decision = await ctx.waterfall('tools/pre-execute', {
      callId: ToolCallId('call-1'),
      name: 'bash',
      arguments: {},
      signal: new AbortController().signal,
    }, () => Promise.resolve({ kind: 'allow' }))
    expect(decision).toEqual({ kind: 'deny', reason: 'capability "bash" is disabled and cannot be executed' })
  })

  it('does not deny On-demand tools so meta_invoke can still execute them', async () => {
    const ctx = await setup({ tools: { 'on-demand': ['mcp__km__search'] } })
    const decision = await ctx.waterfall('tools/pre-execute', {
      callId: ToolCallId('call-1'),
      name: 'mcp__km__search',
      arguments: {},
      signal: new AbortController().signal,
    }, () => Promise.resolve({ kind: 'allow' }))
    expect(decision).toEqual({ kind: 'allow' })
  })

  it('filters the skill catalog to Resident skills at pre-step', async () => {
    const ctx = await setup({ skills: { resident: ['frontend-design'], 'on-demand': ['legacy-skill'] } })
    const message = {
      id: 'msg-1',
      role: 'user',
      content: [{ type: 'text', text: '<available_skills>...</available_skills>' }],
      source: {
        kind: 'skill-catalog',
        form: 'catalog',
        entries: [
          { name: 'frontend-design', description: 'Design guidance' },
          { name: 'legacy-skill', description: 'Low-frequency skill' },
        ],
      },
    } as never
    const decision = await ctx.waterfall('agent/pre-step', {
      agent: { id: 'agent-1' } as never,
      messages: [message],
      turn: 1,
      step: 1,
      signal: new AbortController().signal,
    }, () => Promise.resolve({ kind: 'enter', messages: [message] }))
    expect(decision.kind).toBe('enter')
    if (decision.kind !== 'enter') return
    const [filtered] = decision.messages
    const source = filtered.source as { kind: string; entries: Array<{ name: string }> }
    expect(source.entries.map(entry => entry.name)).toEqual(['frontend-design'])
    const text = (filtered.content[0] as { text: string }).text
    expect(text).toContain('<available_skills>')
    expect(text).not.toContain('legacy-skill')
  })

  it('points the model to meta_search when an On-demand capability exists', async () => {
    const ctx = await setup({ tools: { 'on-demand': ['mcp__km__search'] } })
    ctx.systemPrompt.section({ name: 'late-guidance', order: 9999, text: 'Keep this guidance.' })
    registerTool(ctx, 'meta_search')
    registerTool(ctx, 'meta_invoke')
    registerTool(ctx, 'mcp__km__search')
    await ctx.capability.refresh()

    const assembly = await assembleForStep(ctx)
    const pointer = assembly.sections.find(section => section.name === 'capability-menu-catalog')
    expect(pointer?.order).toBeGreaterThanOrEqual(9999)
    expect(pointer?.text).toContain('meta_search({query})')
    expect(pointer?.text).not.toContain('YAML')
  })

  it('does not inject a catalog pointer when nothing is On-demand', async () => {
    const ctx = await setup({})
    registerTool(ctx, 'meta_search')
    registerTool(ctx, 'meta_invoke')
    await ctx.capability.refresh()

    const assembly = await assembleForStep(ctx)
    expect(assembly.sections.find(section => section.name === 'capability-menu-catalog')).toBeUndefined()
  })
})

describe('capability-policy management surface (能力菜单)', () => {
  it('live-updates config via getConfig/updateConfig', async () => {
    const ctx = await setup({ tools: { resident: ['a'], 'on-demand': ['b'] } })
    registerTool(ctx, 'a')
    registerTool(ctx, 'b')
    const service = ctx.capabilityPolicy

    expect(service.getConfig().tools?.resident).toContain('a')
    expect(service.isResidentTool('b')).toBe(false)

    await service.updateConfig({ tools: { resident: ['a', 'b'] } })
    expect(service.isResidentTool('b')).toBe(true)
    expect(service.getConfig().tools?.resident).toEqual(['a', 'b'])
  })

  it('classifyAll reports every indexed capability and its class', async () => {
    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    await ctx.plugin(policy, {
      stateFile: '',
      tools: { resident: ['mcp__gongfeng__*'], 'on-demand': ['mcp__*'], disabled: ['mcp__km__search'] },
    })

    registerTool(ctx, 'mcp__gongfeng__create_issue')
    registerTool(ctx, 'mcp__km__search')

    await ctx.capability.refresh()
    const classified = ctx.capabilityPolicy.classifyAll()
    const byId = new Map(classified.map(c => [c.id, c]))
    expect(byId.get('mcp__gongfeng__create_issue')?.class).toBe('resident')
    expect(byId.get('mcp__gongfeng__create_issue')?.classLabel).toBe('Resident · 常驻（直接调用）')
    expect(byId.get('mcp__km__search')?.class).toBe('disabled')
    expect(byId.get('mcp__km__search')?.classLabel).toBe('Disabled · 禁用')
    expect(byId.get('mcp__gongfeng__create_issue')?.mandatory).toBe(false)
  })

  it('classifyAll carries a skill\'s agent preset through to the management row', async () => {
    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    // The registry is stubbed: what is under test is the projection from the
    // catalog summary to a management row, and the preset id has to survive it
    // (the UI groups on it and withholds 纳入管理 because of it). Booting the
    // real preset layers would only re-test the registry.
    ctx.provide('capability', {
      search: () => [{
        id: 'preset-skill',
        kind: 'skill',
        name: 'preset-skill',
        summary: 'Ships inside an agent preset',
        source: 'custom',
        preset: 'cordis',
        tags: [],
        uses: 0,
      }],
      get: () => ({
        origin: { provider: 'filesystem', source: 'custom', preset: 'cordis', path: '/presets/cordis/skills/preset-skill' },
      }),
      // The policy awaits a cold-start rebuild before it can classify anything.
      refresh: async () => {},
    } as unknown as registry.CapabilityService)
    await ctx.plugin(policy, { stateFile: '' })

    const row = ctx.capabilityPolicy.classifyAll().find(c => c.id === 'preset-skill')
    expect(row?.preset).toBe('cordis')
    expect(row?.source).toBe('custom')
    // The adopt dialog names the directory it would link; that is the record's
    // own path, which only the detail lookup carries.
    expect(row?.path).toBe('/presets/cordis/skills/preset-skill')
  })

  it('classifyAll surfaces native tools under the built-in server and lets them cycle to On-demand', async () => {
    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    await ctx.plugin(policy, { stateFile: '' })

    registerTool(ctx, 'grep')
    registerTool(ctx, 'mcp__gongfeng__create_issue')
    await ctx.capability.refresh()

    const service = ctx.capabilityPolicy
    const row = service.classifyAll().find(c => c.id === 'grep')
    expect(row?.server).toBe('built-in')
    expect(row?.class).toBe('resident')
    expect(row?.classLabel).toContain('Resident')

    // The UI cycle writes an exact rule; the native reclassifies immediately.
    await service.updateConfig({ tools: { 'on-demand': ['grep'] } })
    expect(service.classifyCapability('grep')).toBe('on-demand')
    expect(service.classifyAll().find(c => c.id === 'grep')?.classLabel).toContain('On-demand')
  })

  it('rejects an update that would disable a meta tool and commits nothing', async () => {
    const ctx = await setup({ tools: { resident: ['bash'] } })
    registerTool(ctx, 'bash')
    const service = ctx.capabilityPolicy

    await expect(service.updateConfig({ tools: { disabled: ['meta_search'] } }))
      .rejects.toThrow(/cannot be disabled/)

    // Compilation happens before the commit, so the rejected config is not
    // observable anywhere: neither in getConfig nor in classification.
    expect(service.getConfig().tools?.disabled).toEqual([])
    expect(service.getConfig().tools?.resident).toEqual(['bash'])
    expect(service.isDisabledTool('meta_search')).toBe(false)
    expect(service.classifyTool('meta_search')).toBe('resident')
  })

  it('classifyAll is not truncated by the registry maxResults default', async () => {
    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    await ctx.plugin(policy, { stateFile: '' })

    // The registry search default is maxResults=20; classifyAll must enumerate
    // every indexed capability regardless (iWiki alone already exceeds it).
    for (let i = 0; i < 25; i += 1) registerTool(ctx, `mcp__gongfeng__tool_${i}`)
    await ctx.capability.refresh()

    const classified = ctx.capabilityPolicy.classifyAll()
    expect(classified.length).toBe(25)
    expect(new Set(classified.map(c => c.id)).size).toBe(25)
  })
})

/** UI tier moves persist outside the watched patch and survive plugin reloads. */
describe('capability-policy persistence (tier writes)', () => {
  it('does not persist a rejected move alongside a valid pending move', async () => {
    const fs = await import('node:fs/promises')
    const { join } = await import('node:path')
    const { tmpdir } = await import('node:os')
    const home = await fs.mkdtemp(join(tmpdir(), 'dsh-policy-rejected-'))
    const patchFile = join(home, 'cordis.patch.yml')
    const stateFile = join(home, 'capability-menu-policy.json')
    const patch = '- insert: []\n'
    await fs.writeFile(patchFile, patch, 'utf8')

    const ctx = await setup({ patchFile, persistDebounceMs: 50 })
    await ctx.capabilityPolicy.updateConfig({ skills: { 'on-demand': ['accepted-skill'] } })
    await expect(ctx.capabilityPolicy.updateConfig({ tools: { disabled: ['meta_search'] } }))
      .rejects.toThrow(/meta tool "meta_search" cannot be disabled/)

    await expect.poll(async () => {
      return (await readTierState(stateFile)).skill.get('accepted-skill')
    }, { timeout: 5_000 }).toBe('on-demand')
    expect((await readTierState(stateFile)).tool.has('meta_search')).toBe(false)
    expect(await fs.readFile(patchFile, 'utf8')).toBe(patch)
  })

  it('persists subsequent moves without touching the patch and restores them on remount', async () => {
    const fs = await import('node:fs/promises')
    const { join } = await import('node:path')
    const home = await fs.mkdtemp(join(tmpdir(), 'dsh-policy-persist-'))
    const patchFile = join(home, 'cordis.patch.yml')
    const stateFile = join(home, 'capability-menu-policy.json')
    const patch = '- insert: []\n'
    await fs.writeFile(patchFile, patch, 'utf8')

    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    await ctx.plugin(policy, {
      patchFile,
      persistDebounceMs: 50,
      tools: { resident: ['mcp__km__search'] },
    })

    registerTool(ctx, 'mcp__km__search', 'Search the knowledge base')
    await ctx.capability.refresh()

    await ctx.capabilityPolicy.updateConfig({ tools: { 'on-demand': ['mcp__km__search'] } })
    await expect.poll(async () => {
      return (await readTierState(stateFile)).tool.get('mcp__km__search')
    }, { timeout: 5_000 }).toBe('on-demand')

    await ctx.capabilityPolicy.updateConfig({ tools: { disabled: ['mcp__km__search'] } })
    await expect.poll(async () => {
      return (await readTierState(stateFile)).tool.get('mcp__km__search')
    }, { timeout: 5_000 }).toBe('disabled')
    expect(await fs.readFile(patchFile, 'utf8')).toBe(patch)
    const restored = await setup({ patchFile, tools: { resident: ['mcp__km__search'] } })
    expect(restored.capabilityPolicy.classifyTool('mcp__km__search')).toBe('disabled')
  })

  it('merges its moves with other state-file edits instead of overwriting them', async () => {
    const fs = await import('node:fs/promises')
    const { join } = await import('node:path')
    const { tmpdir } = await import('node:os')
    const home = await fs.mkdtemp(join(tmpdir(), 'dsh-policy-replay-'))
    const patchFile = join(home, 'cordis.patch.yml')
    const stateFile = join(home, 'capability-menu-policy.json')
    const patch = '- insert: []\n'
    await fs.writeFile(patchFile, patch, 'utf8')

    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    await ctx.plugin(policy, {
      patchFile,
      persistDebounceMs: 50,
      skills: { resident: ['stale'], 'on-demand': ['moved'] },
    })

    await fs.writeFile(stateFile, JSON.stringify({ version: 1, tools: {}, skills: { sneaky: 'on-demand' } }), 'utf8')
    await ctx.capabilityPolicy.updateConfig({ skills: { resident: ['stale', 'moved'] } })
    await expect.poll(async () => {
      return (await readTierState(stateFile)).skill.get('moved')
    }, { timeout: 5_000 }).toBe('resident')
    expect((await readTierState(stateFile)).skill.get('sneaky')).toBe('on-demand')
    expect(await fs.readFile(patchFile, 'utf8')).toBe(patch)
  })

  it('flushes a pending move on teardown without replacing another state-file edit', async () => {
    const fs = await import('node:fs/promises')
    const { join } = await import('node:path')
    const { tmpdir } = await import('node:os')
    const home = await fs.mkdtemp(join(tmpdir(), 'dsh-policy-flush-'))
    const patchFile = join(home, 'cordis.patch.yml')
    const stateFile = join(home, 'capability-menu-policy.json')
    const patch = '- insert: []\n'
    await fs.writeFile(patchFile, patch, 'utf8')

    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    // Keep the write pending until teardown.
    const fiber = await ctx.plugin(policy, {
      patchFile,
      persistDebounceMs: 60_000,
      skills: { resident: ['stale'], 'on-demand': ['moved'] },
    })

    await ctx.capabilityPolicy.updateConfig({ skills: { resident: ['stale', 'moved'] } })
    await fs.writeFile(stateFile, JSON.stringify({ version: 1, tools: {}, skills: { sneaky: 'on-demand' } }), 'utf8')

    await fiber.dispose()

    const saved = await readTierState(stateFile)
    expect(saved.skill.get('moved')).toBe('resident')
    expect(saved.skill.get('sneaky')).toBe('on-demand')
    expect(await fs.readFile(patchFile, 'utf8')).toBe(patch)
  })
})

describe('capability-policy startup', () => {
  it('settles despite a pending initial registry refresh', async () => {
    const ctx = new Context()
    await mountHostServices(ctx)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(registry, { stateFile: '' })
    registerTool(ctx, 'mcp__km__search')
    await ctx.capability.refresh()
    const refresh = vi.spyOn(ctx.capability, 'refresh').mockImplementation(() => new Promise<void>(() => {}))

    vi.useFakeTimers()
    try {
      const mounted = ctx.plugin(policy, {
        patchFile: '',
        tools: { 'on-demand': ['mcp__km__search'] },
      })
      await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
      await vi.advanceTimersByTimeAsync(5_000)
      await mounted
      await vi.advanceTimersByTimeAsync(1)
      expect(ctx.get('capabilityPolicy')).toBeDefined()
      expect(ctx.capabilityPolicy.classifyCapability('mcp__km__search', 'tool')).toBe('on-demand')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('projectAssemblyTools across host contracts', () => {
  const service = {
    isResidentTool: (name: string) => name !== 'mcp__km__search',
    isResidentSkill: () => true,
  } as unknown as policy.CapabilityPolicyService
  const section = (name: string) => ({ name, text: name })

  it('projects tools when the assembly declares them (0.2.1-rc.x contract)', () => {
    const assembly = {
      sections: [section('tool:bash'), section('tool:web_search')],
      contexts: [],
      tools: [{ name: 'bash' }, { name: 'mcp__km__search' }],
      variables: {},
    } as unknown as import('@deepseek-ai/dsh-system-prompt').PromptAssembly

    const projected = policy.projectAssemblyTools(assembly, service)

    expect(projected.tools?.map(tool => tool.name)).toEqual(['bash'])
    expect(projected.sections.map(s => s.name)).toEqual(['tool:bash', 'tool:web_search'])
  })

  it('omits tools when the host does not provide them (0.2.2-rc.1 contract)', () => {
    // 0.2.2-rc.1 merges tool declarations after the waterfall, so the assembly
    // a listener receives has no `tools` key. Touching it used to throw and
    // fail every request before the model was reached.
    const assembly = {
      sections: [section('tool:bash')],
      contexts: [],
      variables: {},
    } as unknown as import('@deepseek-ai/dsh-system-prompt').PromptAssembly

    const projected = policy.projectAssemblyTools(assembly, service)

    expect('tools' in projected).toBe(false)
    expect(projected.sections.map(s => s.name)).toEqual(['tool:bash'])
  })

  it('still drops web guidance for non-Resident web tools without tools present', () => {
    const assembly = {
      sections: [section('tool:bash'), section('tool:web_search'), section('tool:web_fetch')],
      contexts: [],
      variables: {},
    } as unknown as import('@deepseek-ai/dsh-system-prompt').PromptAssembly
    const nonResident = {
      isResidentTool: (name: string) => name !== 'web_search' && name !== 'web_fetch',
      isResidentSkill: () => true,
    } as unknown as policy.CapabilityPolicyService

    const projected = policy.projectAssemblyTools(assembly, nonResident)

    expect(projected.sections.map(s => s.name)).toEqual(['tool:bash'])
    expect('tools' in projected).toBe(false)
  })

  it('returns the same assembly when nothing needs projecting', () => {
    const assembly = {
      sections: [section('tool:bash')],
      contexts: [],
      tools: [{ name: 'bash' }],
      variables: {},
    } as unknown as import('@deepseek-ai/dsh-system-prompt').PromptAssembly

    expect(policy.projectAssemblyTools(assembly, service)).toBe(assembly)
  })
})
