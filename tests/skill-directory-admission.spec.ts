import { afterEach, expect, it } from 'vitest'
import { Context, symbols } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { PtcToolRegistry } from '@deepseek-ai/dsh-tool-registry-ptc'
import { executeToolBatch } from '@deepseek-ai/dsh-tools/pipeline'
import * as NativeRegistry from '@deepseek-ai/dsh-tool-registry-native'
import { mountHostServices } from './host-setup.ts'
import { executeOne } from './execute-one.ts'
import { installSkillDirectoryAdmission } from '../src/skill-directory-admission.ts'
import * as registry from '../src/registry.ts'
import * as policy from '../src/policy.ts'
import * as invoke from '../src/invoke.ts'
import * as search from '../src/search.ts'
import { SHARED_POLICY } from '../src/policy-defaults.ts'

const contexts: Context[] = []
afterEach(async () => { for (const ctx of contexts.splice(0)) await ctx.fiber.dispose() })
const agent = (id: string, preset?: string) => ({ id, options: {}, ctx: new Context(), session: { header: { cwd: process.cwd(), agentPreset: preset } } }) as Agent
const names = ['a-lazy', 'b-resident', 'c-disabled', 'd-resident']
async function setup() {
  const ctx = new Context()
  contexts.push(ctx)
  await mountHostServices(ctx)
  await ctx.plugin(NativeRegistry)
  await ctx.plugin(SkillRegistry)
  for (const name of names) ctx.skills.register({ name, description: name, content: `Body ${name}`, source: 'runtime' })
  return ctx
}
function directory(ctx: Context, before: (agent: Agent) => Promise<void> = async () => {}) {
  ctx.tools.register(defineTool({
    name: 'deep_ptc_tools', description: 'Directory fixture: list before search/pagination, as in Deep PTC 3.0.2',
    parameters: { action: { type: 'string' }, query: { type: 'string' }, offset: { type: 'integer' }, limit: { type: 'integer' } },
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    async execute(args, exec) {
      await before(exec.agent!)
      const rows = (await ctx.skills.list({ scope: exec.agent })).filter(row => row.name.includes(args.query ?? ''))
      const offset = args.offset ?? 0, limit = args.limit ?? 1
      return { available: true, total: rows.length, results: rows.slice(offset, offset + limit),
        nextOffset: offset + limit < rows.length ? offset + limit : null, loadWith: 'skill' }
    },
  }))
}
async function call(ctx: Context, viewer: Agent, name = 'deep_ptc_tools', args: unknown = { action: 'skills' }) {
  return executeOne(ctx, { callId: ToolCallId('test'), name, arguments: args, signal: new AbortController().signal, agent: viewer })
}
function value(result: Awaited<ReturnType<typeof call>>): any {
  expect(result.isError).not.toBe(true)
  return JSON.parse(result.content.map(block => block.type === 'text' ? block.text : '').join(''))
}

it('applies shared defaults to real discovery and invocation in a newly created mode', async () => {
  const ctx = await setup()
  directory(ctx)
  await ctx.plugin(registry, { stateFile: '' })
  await ctx.plugin(search)
  await ctx.plugin(invoke)
  await ctx.plugin(policy, { stateFile: '' })
  await ctx.capabilityPolicy.setOverrides(SHARED_POLICY, [{ kind: 'skills', id: 'a-lazy', tier: 'on-demand' }, { kind: 'skills', id: 'c-disabled', tier: 'disabled' }])
  await ctx.capability.refresh()
  const viewer = agent('new-session', 'new-custom-mode')
  expect(value(await call(ctx, viewer)).total).toBe(2)
  const found = await call(ctx, viewer, 'meta_search', { query: 'a-lazy' })
  expect(found.isError).not.toBe(true)
  expect(JSON.stringify(found.content)).toContain('a-lazy')
  expect((await call(ctx, viewer, 'meta_invoke', { id: 'a-lazy', kind: 'skill' })).isError).not.toBe(true)
  expect((await call(ctx, viewer, 'meta_invoke', { id: 'c-disabled', kind: 'skill' })).isError).toBe(true)
})

it('filters before pagination, updates policy, and preserves meta discovery/loading and direct skill semantics', async () => {
  const ctx = await setup()
  directory(ctx)
  ctx.tools.register(defineTool({
    name: 'skill', description: 'Load a skill', parameters: { name: { type: 'string', required: true } },
    output: { schema: { type: 'string' }, render: (_args, body) => [{ type: 'text', text: body }] },
    execute: async (args, exec) => (await ctx.skills.get(args.name, { scope: exec.agent }))!.content,
  }))
  await ctx.plugin(registry, { stateFile: '' })
  await ctx.plugin(search)
  await ctx.plugin(invoke)
  await ctx.plugin(policy, { stateFile: '', skills: { 'on-demand': ['a-lazy'], disabled: ['c-disabled'] } })
  await ctx.capabilityPolicy.ready()
  await ctx.capability.refresh()
  const viewer = agent('current')
  const first = value(await call(ctx, viewer))
  expect(first.total).toBe(2)
  expect(first.results.map((row: any) => row.name)).toEqual(['b-resident'])
  expect(first.nextOffset).toBe(1)
  const second = value(await call(ctx, viewer, 'deep_ptc_tools', { action: 'skills', offset: 1 }))
  expect(second.results.map((row: any) => row.name)).toEqual(['d-resident'])
  expect(second.nextOffset).toBeNull()
  expect(value(await call(ctx, viewer, 'deep_ptc_tools', { action: 'skills', query: 'lazy' })).total).toBe(0)
  expect((await ctx.skills.list({ scope: viewer })).map(row => row.name)).toEqual(names)
  expect(ctx.capability.get('a-lazy', 'skill')).toBeDefined()
  const found = await call(ctx, viewer, 'meta_search', { query: 'a-lazy' })
  expect(found.isError).not.toBe(true)
  expect(JSON.stringify(found.content)).toContain('a-lazy')
  expect((await call(ctx, viewer, 'meta_invoke', { id: 'a-lazy', kind: 'skill' })).isError).not.toBe(true)
  expect((await call(ctx, viewer, 'skill', { name: 'a-lazy' })).isError).not.toBe(true)
  expect((await call(ctx, viewer, 'skill', { name: 'c-disabled' })).isError).toBe(true)
  expect((await call(ctx, viewer, 'meta_invoke', { id: 'c-disabled', kind: 'skill' })).isError).toBe(true)
  await ctx.capabilityPolicy.setOverrides('', [{ kind: 'skills', id: 'a-lazy', tier: 'resident' }])
  expect(value(await call(ctx, viewer)).total).toBe(3)
  await ctx.capabilityPolicy.setOverrides('deep-ptc', [{ kind: 'skills', id: 'a-lazy', tier: 'on-demand' }])
  expect(value(await call(ctx, agent('deep', 'deep-ptc'))).total).toBe(3)
  expect(value(await call(ctx, agent('standard', 'standard'))).total).toBe(4)
})

it('isolates concurrent agents and leaves other directory actions and ordinary reads intact', async () => {
  const ctx = await setup()
  let enter!: () => void, release!: () => void
  const entered = new Promise<void>(resolve => { enter = resolve })
  const blocked = new Promise<void>(resolve => { release = resolve })
  directory(ctx, async viewer => { if (viewer.id === 'first') { enter(); await blocked } })
  installSkillDirectoryAdmission(ctx, (name, viewer) => name === (viewer.id === 'first' ? 'b-resident' : 'd-resident'))
  const first = call(ctx, agent('first'))
  await entered
  try {
    expect(value(await call(ctx, agent('second'))).results[0].name).toBe('d-resident')
    expect((await ctx.skills.list()).length).toBe(4)
    expect(value(await call(ctx, agent('second'), 'deep_ptc_tools', { action: 'search' })).total).toBe(4)
  } finally { release() }
  expect(value(await first).results[0].name).toBe('b-resident')
})

it.each([0, 1])('restores the skill reader when overlapping policy mount %i is disposed first', async first => {
  const ctx = await setup()
  directory(ctx)
  const target = (ctx.skills as any)[symbols.original]
  const original = target.list
  const mounts = []
  for (const allowed of ['b-resident', 'd-resident']) {
    mounts.push(ctx.plugin({ inject: ['skills', 'tools'], apply(child: Context) { installSkillDirectoryAdmission(child, name => name === allowed) } }))
    await mounts.at(-1)
  }
  const viewer = agent('current')
  expect(value(await call(ctx, viewer)).results[0].name).toBe('d-resident')
  await mounts[first].dispose()
  expect(value(await call(ctx, viewer)).results[0].name).toBe(first ? 'b-resident' : 'd-resident')
  await mounts[1 - first].dispose()
  expect(target.list).toBe(original)
  expect(value(await call(ctx, viewer)).total).toBe(4)
})


it('filters a binding dispatched through the real PTC registry pipeline', async () => {
  const ctx = await setup()
  directory(ctx)
  const root = new PtcToolRegistry(ctx, { name: 'run_code' })
  root.register(ctx.tools.get('deep_ptc_tools')!)
  installSkillDirectoryAdmission(ctx, name => name === 'b-resident')
  const batch = await executeToolBatch({
    calls: [{ type: 'tool-call', id: ToolCallId('ptc'), name: 'deep_ptc_tools', arguments: '{"action":"skills"}' }],
    agent: agent('ptc'), signal: new AbortController().signal, maxParallelToolCalls: 1,
  }, (root as any).pipeline)
  expect(value(batch.results[0].result).total).toBe(1)
  expect(value(batch.results[0].result).results[0].name).toBe('b-resident')
})

it('leaves discovery intact after a failed directory invocation', async () => {
  const ctx = await setup()
  directory(ctx, async () => { throw new Error('directory unavailable') })
  installSkillDirectoryAdmission(ctx, () => false)
  expect((await call(ctx, agent('failure'))).isError).toBe(true)
  expect((await ctx.skills.list()).map(row => row.name)).toEqual(names)
})

it('does not pass the restricted view to a nested unrelated tool or a different scope', async () => {
  const ctx = await setup()
  const viewer = agent('directory'), other = agent('other')
  let nestedTotal = 0, otherTotal = 0
  ctx.tools.register(defineTool({
    name: 'other_reader', description: 'Independent skill consumer', parameters: {},
    output: { schema: { type: 'json' }, render: (_args, result) => [{ type: 'text', text: JSON.stringify(result) }] },
    execute: async (_args, exec) => ({ total: (await ctx.skills.list({ scope: exec.agent })).length }),
  }))
  directory(ctx, async () => {
    nestedTotal = value(await call(ctx, viewer, 'other_reader', {})).total
    otherTotal = (await ctx.skills.list({ scope: other })).length
  })
  installSkillDirectoryAdmission(ctx, name => name === 'b-resident')
  expect(value(await call(ctx, viewer)).total).toBe(1)
  expect(nestedTotal).toBe(4)
  expect(otherTotal).toBe(4)
})
