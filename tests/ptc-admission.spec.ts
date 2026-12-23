import { expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { installToolAdmission, getPtcToolBinding, getUnfilteredToolSchemas } from '../src/tool-admission.ts'
import { runWithPtcForward } from '../src/ptc-admission.ts'

const def = (name: string, extra: Record<string, unknown> = {}) => ({
  name, description: name, parameters: { type: 'object', properties: {} }, ...extra,
}) as unknown as ToolDefinition

function setupHybrid(bindings: ToolDefinition[]) {
  const rawBindings = vi.fn(() => bindings)
  // The shape dsh-flash-presets selects: a closure facade with bindings() only.
  const root = {
    bindings: rawBindings,
    get: vi.fn(),
    getAll: vi.fn(() => [def('run_code')]),
    register: vi.fn(),
    include: vi.fn(),
  }
  const target = {
    getAll: vi.fn(() => [def('run_code')]),
    selectBaseRoot: vi.fn(() => root),
  }
  const disposers: (() => void)[] = []
  const ctx = {
    tools: target,
    logger: { warn: vi.fn() },
    effect: (start: () => () => void) => disposers.push(start()),
  } as unknown as Context
  return { root, target, ctx, disposers, rawBindings }
}

it('treats a closure facade root (flash-presets) as a PTC catalog and filters its bindings', () => {
  const f = setupHybrid([def('a'), def('b')])
  installToolAdmission(f.ctx, name => name === 'a')
  const agent = { id: 'current' } as Agent

  expect(getUnfilteredToolSchemas(f.target as never, agent).map(item => item.name)).toEqual(['run_code', 'a', 'b'])
  expect(getPtcToolBinding(f.target as never, agent, 'b')?.definition.name).toBe('b')
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['a'])
  // The facade never had a binding() method; admission must not add one.
  expect('binding' in f.root).toBe(false)

  f.disposers.forEach(dispose => dispose())
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['a', 'b'])
})

function setup(bindings: ToolDefinition[]) {
  const rawBindings = vi.fn(() => bindings)
  const rawBinding = vi.fn((name: string) => bindings.find(item => item.name === name))
  const root = {
    bindings: rawBindings,
    binding: rawBinding,
    renderSdk: vi.fn(() => ''),
    pipeline: { tag: 'pipeline' },
  }
  const selectBaseRoot = vi.fn(() => root)
  const rawGetAll = vi.fn(() => [def('run_code')])
  const target = { getAll: rawGetAll, selectBaseRoot }
  const disposers: (() => void)[] = []
  const ctx = {
    tools: target,
    logger: { warn: vi.fn() },
    effect: (start: () => () => void) => disposers.push(start()),
  } as unknown as Context
  return { bindings, root, target, ctx, disposers, rawGetAll, rawBindings }
}

it('indexes the PTC bindings that getAll() cannot see, and filters them through the policy', () => {
  const f = setup([def('a'), def('b')])
  installToolAdmission(f.ctx, name => name === 'a')
  const agent = { id: 'current' } as Agent

  // The unmanaged PTC entry stays in getAll; the program bindings are appended
  // so the settings page and capability registry can see them.
  expect(f.target.getAll(agent)).toEqual([def('run_code')])
  expect(getUnfilteredToolSchemas(f.target as never, agent).map(item => item.name)).toEqual(['run_code', 'a', 'b'])

  // The model-facing PTC bindings keep only the admitted tools.
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['a'])
  expect(f.root.binding('a', agent)?.name).toBe('a')
  expect(f.root.binding('b', agent)).toBeUndefined()

  // Program lookup outside admission is still resolvable for meta_invoke's
  // direct pipeline dispatch and for getDetail().
  expect(getPtcToolBinding(f.target as never, agent, 'b')?.definition.name).toBe('b')

  f.disposers.forEach(dispose => dispose())
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['a', 'b'])
})

it('pins one admitted binding set per PTC step', () => {
  let allowed = 'a'
  const f = setup([def('a'), def('b')])
  installToolAdmission(f.ctx, name => name === allowed)
  const agent = { id: 'current' } as Agent
  const step = { agent }

  expect(f.root.bindings(agent, step).map(item => item.name)).toEqual(['a'])
  allowed = 'b'
  expect(f.root.bindings(agent, step).map(item => item.name)).toEqual(['a'])
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['b'])
})

it('authorizes a meta_invoke forward for the target root only, without leaking it to programs', () => {
  const f = setup([def('a'), def('b')])
  installToolAdmission(f.ctx, name => name === 'a')
  const agent = { id: 'current' } as Agent
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['a'])
  expect(runWithPtcForward(f.root as never, () => f.root.bindings(agent).map(item => item.name))).toEqual(['a', 'b'])
  expect(f.root.bindings(agent).map(item => item.name)).toEqual(['a'])
})

it('marks admitted bindings resident in Deep PTC so its compact catalog keeps them', () => {
  const f = setup([def('a'), def('b'), def('deep_ptc_tools')])
  installToolAdmission(f.ctx, name => name === 'a' || name === 'deep_ptc_tools')
  const agent = { id: 'current' } as Agent
  const names = f.root.bindings(agent).map(item => item.name)
  expect(names).toEqual(['a', 'deep_ptc_tools'])
  expect(f.root.bindings(agent).every(item => (item as { resident?: boolean }).resident === true)).toBe(true)
  // The on-demand tool is not decorated into the Deep PTC surface.
  expect(runWithPtcForward(f.root as never, () => f.root.bindings(agent).map(item => item.name)))
    .toEqual(['a', 'b', 'deep_ptc_tools'])
})
