import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'

vi.hoisted(() => {
  vi.stubGlobal('__CAPABILITY_MENU_VERSION__', 'test')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({
  IconTriangleRightFillMedium: () => null,
  IconTriangleRightFill14: () => null,
}))

import { PolicyTransfer } from '../src/client/PolicyTransfer.tsx'
import { PresetPolicySaves } from '../src/client/preset-policy-saves.ts'
import { createPolicySnapshot, serializePolicySnapshot } from '../src/policy-snapshot.ts'
import type { CapabilityPolicyRemote, CapabilityRow } from '../src/client/catalog-client.ts'
import type { CapabilitySectionInjected } from '../src/client/capability-ui.ts'

const t = ((key: string) => key) as unknown as CapabilitySectionInjected['t']

const rows: readonly CapabilityRow[] = [
  { id: 'bash', kind: 'tool', name: 'bash', class: 'resident', mandatory: true },
  { id: 'mcp__gh__create', kind: 'tool', name: 'create', server: 'gh', class: 'on-demand', mandatory: false },
  { id: 'writing', kind: 'skill', name: 'writing', class: 'disabled', mandatory: false },
]

const validText = serializePolicySnapshot(createPolicySnapshot({
  pluginVersion: '0.4.1',
  mode: 'cordis',
  choices: {
    tools: { 'mcp__gh__create': 'resident' },
    skills: { writing: 'disabled' },
  },
}))

let rendered: ReactTestRenderer | undefined

beforeEach(() => {
  rendered = undefined
})

afterEach(() => {
  act(() => rendered?.unmount())
  rendered = undefined
})

function button(label: string) {
  return rendered!.root.findAllByType('button').find(node => node.children.includes(label))!
}

function alerts(): string[] {
  return rendered!.root.findAllByProps({ role: 'alert' }).map(node => JSON.stringify(node.children))
}

function textareas() {
  return rendered!.root.findAllByType('textarea')
}

/** Let a fire-and-forget click handler run through its awaited RPC calls. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function mount(remoteOverrides: Record<string, unknown> = {}, preset = 'cordis') {
  const setPolicyChoices = vi.fn(async () => ({ ok: true as const, value: undefined }))
  const remote = { setPolicyChoices, ...remoteOverrides } as unknown as CapabilityPolicyRemote
  const saves = new PresetPolicySaves(() => remote)
  await act(async () => {
    rendered = create(createElement(PolicyTransfer, {
      remote,
      preset,
      modeLabel: preset,
      rows,
      saves,
      t,
    }))
  })
  return { remote, saves, setPolicyChoices }
}

async function openImport(text: string): Promise<void> {
  act(() => button('policyImport').props.onClick())
  act(() => textareas()[0].props.onChange({ currentTarget: { value: text } }))
}

async function validate(): Promise<void> {
  act(() => button('policyValidate').props.onClick())
  await settle()
}

async function confirm(): Promise<void> {
  act(() => button('policyImportConfirm').props.onClick())
  await settle()
}

describe('policy export', () => {
  it('shows a versioned snapshot of the current mode with mandatory tools omitted', async () => {
    const getPolicyChoices = vi.fn(async () => ({
      ok: true as const,
      value: {
        tools: { bash: 'resident', 'mcp__gh__create': 'on-demand' },
        skills: { writing: 'disabled' },
      },
    }))
    const { setPolicyChoices } = await mount({ getPolicyChoices })
    act(() => button('policyExport').props.onClick())
    await settle()
    expect(getPolicyChoices).toHaveBeenCalledExactlyOnceWith('cordis')
    const textarea = textareas()[0]
    expect(textarea.props.readOnly).toBe(true)
    expect(rendered!.root.findByType('details').props.open).not.toBe(true)
    expect(JSON.parse(textarea.props.value)).toEqual({
      schema: 'dsh-capability-menu/policy',
      version: 1,
      pluginVersion: 'test',
      mode: 'cordis',
      choices: {
        tools: { 'mcp__gh__create': 'on-demand' },
        skills: { writing: 'disabled' },
      },
    })
    // With no pending edits, export does not write any choices.
    expect(setPolicyChoices).not.toHaveBeenCalled()
    expect(alerts()).toEqual([])
  })

  it.each(['pending', 'in-flight'] as const)('waits for %s edits before reading the export snapshot', async phase => {
    const stored = { tools: { 'mcp__gh__create': 'on-demand' as 'on-demand' | 'disabled' }, skills: {} }
    let finishWrite!: () => void
    const writeFinished = new Promise<void>(resolve => { finishWrite = resolve })
    const setPolicyChoices = vi.fn(async () => {
      await writeFinished
      stored.tools['mcp__gh__create'] = 'disabled'
      return { ok: true as const, value: undefined }
    })
    const getPolicyChoices = vi.fn(async () => ({ ok: true as const, value: structuredClone(stored) }))
    const { saves } = await mount({ setPolicyChoices, getPolicyChoices })
    const queue = saves.forPreset('cordis')
    queue.enqueue([{ kind: 'tools', id: 'mcp__gh__create', tier: 'disabled' }])
    const writing = phase === 'in-flight' ? queue.flush() : undefined

    act(() => button('policyExport').props.onClick())
    await settle()
    expect(getPolicyChoices).not.toHaveBeenCalled()
    expect(textareas()).toHaveLength(0)

    finishWrite()
    await writing
    await settle()
    expect(setPolicyChoices).toHaveBeenCalledExactlyOnceWith('cordis', [
      { kind: 'tools', id: 'mcp__gh__create', tier: 'disabled' },
    ])
    expect(getPolicyChoices).toHaveBeenCalledExactlyOnceWith('cordis')
    expect(JSON.parse(textareas()[0].props.value).choices.tools['mcp__gh__create']).toBe('disabled')
    expect(queue.dirty).toBe(false)
  })

  it('blocks export when pending edits cannot be saved', async () => {
    const setPolicyChoices = vi.fn(async () => { throw new Error('offline') })
    const getPolicyChoices = vi.fn()
    const { saves } = await mount({ setPolicyChoices, getPolicyChoices })
    const queue = saves.forPreset('cordis')
    queue.enqueue([{ kind: 'skills', id: 'writing', tier: 'resident' }])

    act(() => button('policyExport').props.onClick())
    await settle()
    expect(setPolicyChoices).toHaveBeenCalledOnce()
    expect(getPolicyChoices).not.toHaveBeenCalled()
    expect(textareas()).toHaveLength(0)
    expect(alerts().join('')).toContain('syncSaveFirst')
    expect(button('policyCopy').props.disabled).toBe(true)
    expect(button('policyDownload').props.disabled).toBe(true)
    expect(queue.dirty).toBe(true)
  })

  it('does not retry failed edits in another mode when exporting the current mode', async () => {
    const setPolicyChoices = vi.fn(async () => { throw new Error('offline') })
    const getPolicyChoices = vi.fn(async () => ({ ok: true as const, value: { tools: {}, skills: {} } }))
    const { saves } = await mount({ setPolicyChoices, getPolicyChoices })
    const otherQueue = saves.forPreset('minimal')
    otherQueue.enqueue([{ kind: 'skills', id: 'writing', tier: 'resident' }])
    await otherQueue.flush()
    setPolicyChoices.mockClear()

    act(() => button('policyExport').props.onClick())
    await settle()
    expect(setPolicyChoices).not.toHaveBeenCalled()
    expect(getPolicyChoices).toHaveBeenCalledExactlyOnceWith('cordis')
    expect(textareas()).toHaveLength(1)
    expect(alerts()).toEqual([])
    expect(otherQueue.dirty).toBe(true)
  })

  it('reports a host failure instead of showing a partial snapshot', async () => {
    const getPolicyChoices = vi.fn(async () => ({
      ok: false as const,
      error: { code: 'gateway/unavailable', message: 'host offline' },
    }))
    await mount({ getPolicyChoices })
    act(() => button('policyExport').props.onClick())
    await settle()
    expect(textareas()).toHaveLength(0)
    expect(alerts().join('')).toContain('host offline')
  })

  it('explains that export needs the host RPC when the remote does not provide it', async () => {
    await mount()
    act(() => button('policyExport').props.onClick())
    await settle()
    expect(alerts().join('')).toContain('policyUnavailable')
    expect(textareas()).toHaveLength(0)
  })
})

describe('policy import', () => {
  it('rejects invalid text with a clear error and never touches the save path', async () => {
    const { setPolicyChoices } = await mount()
    await openImport('{ not json')
    await validate()
    expect(alerts()).toHaveLength(1)
    expect(alerts()[0]).toContain('policyErrorInvalidJson')
    expect(button('policyImportConfirm').props.disabled).toBe(true)
    expect(setPolicyChoices).not.toHaveBeenCalled()
  })

  it.each([
    ['an unsupported version', JSON.stringify({ ...JSON.parse(validText), version: 2 }), 'policyErrorUnsupportedVersion'],
    ['a wrong schema', JSON.stringify({ ...JSON.parse(validText), schema: 'other/policy' }), 'policyErrorInvalidSchema'],
    ['an unknown root field', JSON.stringify({ ...JSON.parse(validText), credentials: { token: 'x' } }), 'policyErrorUnknownField'],
    ['an unknown choices field', JSON.stringify({ ...JSON.parse(validText), choices: { ...JSON.parse(validText).choices, servers: { gh: 'disabled' } } }), 'policyErrorUnknownField'],
    ['a bad tier', JSON.stringify({ ...JSON.parse(validText), choices: { tools: { 'mcp__gh__create': 'always' }, skills: {} } }), 'policyErrorInvalidTier'],
    ['a snapshot for another mode', JSON.stringify({ ...JSON.parse(validText), mode: 'minimal' }), 'policyErrorModeMismatch'],
    ['a mandatory tool', JSON.stringify({ ...JSON.parse(validText), choices: { tools: { bash: 'disabled' }, skills: {} } }), 'policyErrorMandatory'],
    ['a malformed shape', JSON.stringify({ schema: 'dsh-capability-menu/policy', version: 1 }), 'policyErrorInvalidShape'],
  ])('rejects %s without calling the save path', async (_name, text, key) => {
    const { setPolicyChoices } = await mount()
    await openImport(text)
    await validate()
    expect(alerts().join('')).toContain(key)
    expect(button('policyImportConfirm').props.disabled).toBe(true)
    expect(setPolicyChoices).not.toHaveBeenCalled()
  })

  it('previews a valid snapshot and applies it through the existing preset save queue', async () => {
    const { setPolicyChoices, saves } = await mount()
    await openImport(validText)
    await validate()
    expect(alerts()).toEqual([])
    expect(JSON.stringify(rendered!.toJSON())).toContain('policyImportPreview')
    // Validation alone must not write anything.
    expect(setPolicyChoices).not.toHaveBeenCalled()
    expect(button('policyImportConfirm').props.disabled).toBe(false)

    await confirm()
    expect(setPolicyChoices).toHaveBeenCalledExactlyOnceWith('cordis', [
      { kind: 'tools', id: 'mcp__gh__create', tier: 'resident' },
      { kind: 'skills', id: 'writing', tier: 'disabled' },
    ])
    expect(saves.dirty).toBe(false)
    expect(saves.failures).toEqual([])
    expect(saves.forPreset('cordis').choices).toEqual([])
    expect(JSON.stringify(rendered!.toJSON())).toContain('policyImportDone')
    expect(rendered!.root.findAllByType('dialog')).toHaveLength(0)
  })

  it('keeps the dialog open and reports the error when the save fails', async () => {
    const setPolicyChoices = vi.fn(async () => ({
      ok: false as const,
      error: { code: 'gateway/rejected', message: 'policy write refused' },
    }))
    const { saves } = await mount({ setPolicyChoices })
    await openImport(validText)
    await validate()
    await confirm()
    expect(alerts().join('')).toContain('policy write refused')
    expect(rendered!.root.findAllByType('dialog')).toHaveLength(1)
    expect(saves.failures.map(([preset]) => preset)).toEqual(['cordis'])
    expect(JSON.stringify(rendered!.toJSON())).not.toContain('policyImportDone')
  })

  it('refuses to import over a failed pending tier edit instead of silently merging', async () => {
    const setPolicyChoices = vi.fn(async () => {
      throw new Error('offline')
    })
    const { saves } = await mount({ setPolicyChoices })
    saves.forPreset('cordis').enqueue([{ kind: 'skills', id: 'writing', tier: 'resident' }])
    await saves.forPreset('cordis').flush()
    expect(saves.failures).toHaveLength(1)

    await openImport(validText)
    await validate()
    await confirm()
    expect(alerts().join('')).toContain('syncSaveFirst')
    // Only the failed tier edit was retried; the import was not layered on top.
    expect(setPolicyChoices.mock.calls).toEqual([
      ['cordis', [{ kind: 'skills', id: 'writing', tier: 'resident' }]],
      ['cordis', [{ kind: 'skills', id: 'writing', tier: 'resident' }]],
    ])
    expect(rendered!.root.findAllByType('dialog')).toHaveLength(1)
  })

  it('rejects an empty snapshot and allows importing an empty choice set without writing', async () => {
    const { setPolicyChoices } = await mount()
    const empty = serializePolicySnapshot(createPolicySnapshot({
      pluginVersion: '0.4.1',
      mode: 'cordis',
      choices: { tools: {}, skills: {} },
    }))
    await openImport(empty)
    await validate()
    expect(alerts()).toEqual([])
    expect(JSON.stringify(rendered!.toJSON())).toContain('policyImportEmpty')
    expect(button('policyImportConfirm').props.disabled).toBe(true)
    expect(setPolicyChoices).not.toHaveBeenCalled()
  })

  it('clears the previous preview as soon as the text changes', async () => {
    const { setPolicyChoices } = await mount()
    await openImport(validText)
    await validate()
    expect(JSON.stringify(rendered!.toJSON())).toContain('policyImportPreview')
    act(() => textareas()[0].props.onChange({ currentTarget: { value: `${validText} ` } }))
    expect(JSON.stringify(rendered!.toJSON())).not.toContain('policyImportPreview')
    expect(button('policyImportConfirm').props.disabled).toBe(true)
    expect(setPolicyChoices).not.toHaveBeenCalled()
  })

  it('rejects oversized files before reading and clears the previous preview', async () => {
    const { setPolicyChoices } = await mount()
    await openImport(validText)
    await validate()
    const read = vi.fn(async () => validText)
    const input = rendered!.root.findByType('input')
    act(() => input.props.onChange({ currentTarget: { files: [{ size: 5 * 1024 * 1024, text: read }], value: 'large.json' } }))
    await settle()
    expect(read).not.toHaveBeenCalled()
    expect(alerts().join('')).toContain('policyErrorTooLarge')
    expect(button('policyImportConfirm').props.disabled).toBe(true)
    expect(setPolicyChoices).not.toHaveBeenCalled()
  })
})
