import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import type { CapabilityPolicyRemote, CatalogDocs } from '../src/client/catalog-client.ts'
import { CatalogDocsDialog, useCatalogDocs } from '../src/client/CatalogDocsDialog.tsx'
import { PluginUpdateDialog, usePluginUpdate } from '../src/client/PluginUpdateDialog.tsx'
import { createSearchSettingsSnapshot, serializeSearchSettingsSnapshot } from '../src/search-settings-snapshot.ts'

vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({
  Button: 'button', IconTriangleRightFillMedium: () => null,
}))
vi.mock('../src/client/capability-controls.tsx', () => ({ PLUGIN_VERSION: '0.4.1' }))

const t = (key: string): string => key
let rendered: ReactTestRenderer | undefined

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
  vi.stubGlobal('window', { setInterval, clearInterval })
})
afterEach(() => {
  act(() => rendered?.unmount())
  rendered = undefined
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function button(label: string) {
  return rendered!.root.findAllByType('button').find(node => node.children.includes(label))!
}

describe('capability dialogs', () => {
  it('previews and imports global search settings from the catalog tab', async () => {
    const docs: CatalogDocs = { policyYaml: 'mode: standard', summaryMaxChars: 200,
      searchSettingsEnabled: true, onDemand: [] }
    const importSettings = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const remote = {
      getCatalogDocs: async () => ({ ok: true, value: docs }),
      getSearchSettings: async () => ({ ok: true, value: { summaryMaxChars: 200, descriptions: {} } }),
      importSearchSettings: importSettings,
    } as unknown as CapabilityPolicyRemote
    let catalog!: ReturnType<typeof useCatalogDocs>
    function Harness() {
      catalog = useCatalogDocs(remote, t, vi.fn())
      return createElement(CatalogDocsDialog, { catalog, t, remote, preset: 'standard',
        modeLabel: 'Standard', rows: [], saves: {} as never })
    }
    await act(async () => { rendered = create(createElement(Harness)) })
    await act(async () => { await catalog.openCatalogDocs() })
    expect(rendered!.root.findByProps({ className: 'mc-catalog-actions' }).findAllByType('button')
      .map(node => node.children[0])).toEqual(['policyExport', 'policyImport'])
    act(() => button('catalogOnDemand').props.onClick())
    expect(rendered!.root.findByProps({ className: 'mc-catalog-actions' }).findAllByType('button')
      .map(node => node.children[0])).toEqual(['searchExport', 'searchImport'])
    act(() => button('searchImport').props.onClick())
    const backup = serializeSearchSettingsSnapshot(createSearchSettingsSnapshot({
      summaryMaxChars: 160, descriptions: { 'tool:mcp__future__search': 'Custom discovery text' },
    }))
    act(() => rendered!.root.findByType('textarea').props.onChange({ currentTarget: { value: backup } }))
    await act(async () => { button('policyValidate').props.onClick() })
    expect(JSON.stringify(rendered!.toJSON())).toContain('searchTransferPreview')
    await act(async () => { button('policyImportConfirm').props.onClick() })
    expect(importSettings).toHaveBeenCalledWith({ summaryMaxChars: 160,
      descriptions: { 'tool:mcp__future__search': 'Custom discovery text' } })
  })

  it('explains a stale host route without exposing the transport error', async () => {
    const docs: CatalogDocs = { policyYaml: 'mode: standard', summaryMaxChars: 200,
      searchSettingsEnabled: true, onDemand: [] }
    const remote = {
      getCatalogDocs: async () => ({ ok: true, value: docs }),
      getSearchSettings: async () => { throw new Error('transport failure for /api/capabilityPolicy/getSearchSettings: HTTP 404') },
    } as unknown as CapabilityPolicyRemote
    let catalog!: ReturnType<typeof useCatalogDocs>
    function Harness() {
      catalog = useCatalogDocs(remote, t, vi.fn())
      return createElement(CatalogDocsDialog, { catalog, t, remote, preset: 'standard',
        modeLabel: 'Standard', rows: [], saves: {} as never })
    }
    await act(async () => { rendered = create(createElement(Harness)) })
    await act(async () => { await catalog.openCatalogDocs() })
    act(() => button('catalogOnDemand').props.onClick())
    await act(async () => { button('searchExport').props.onClick() })
    const alerts = rendered!.root.findAllByProps({ role: 'alert' })
    expect(alerts.map(node => node.children.join(''))).toContain('searchHostRestart')
  })

  it('validates and saves the catalog summary limit, then shows the returned host setting', async () => {
    let docs: CatalogDocs = {
      policyYaml: 'mode: standard',
      summaryMaxChars: 200,
      searchSettingsEnabled: true,
      onDemand: [],
    }
    const save = vi.fn(async (value: number) => {
      docs = { ...docs, summaryMaxChars: value }
      return { ok: true as const, value: undefined }
    })
    const remote = {
      getCatalogDocs: async () => ({ ok: true, value: docs }),
      updateSummaryMaxChars: save,
    } as unknown as CapabilityPolicyRemote
    const notice = vi.fn()
    let catalog!: ReturnType<typeof useCatalogDocs>
    function Harness() {
      catalog = useCatalogDocs(remote, t, notice)
      return createElement(CatalogDocsDialog, {
        catalog, t, remote, preset: 'standard', modeLabel: 'Standard', rows: [], saves: {} as never,
      })
    }
    await act(async () => {
      rendered = create(createElement(Harness))
    })
    await act(async () => {
      await catalog.openCatalogDocs()
    })
    expect(JSON.stringify(rendered!.toJSON())).toContain('mode: standard')
    expect(button('policyExport')).toBeDefined()
    expect(button('searchExport')).toBeUndefined()
    act(() => button('catalogOnDemand').props.onClick())
    expect(button('policyExport')).toBeUndefined()
    expect(button('searchExport')).toBeDefined()
    act(() => rendered!.root.findByType('input').props.onChange({ target: { value: '10' } }))
    await act(async () => {
      button('searchMetadataSave').props.onClick()
    })
    expect(save).not.toHaveBeenCalled()
    expect(JSON.stringify(rendered!.toJSON())).toContain('summaryLimitInvalid')

    act(() => rendered!.root.findByType('input').props.onChange({ target: { value: '300' } }))
    await act(async () => {
      button('searchMetadataSave').props.onClick()
    })
    expect(save).toHaveBeenCalledWith(300)
    expect(notice).toHaveBeenCalledWith('summaryLimitSaved')
    expect(rendered!.root.findByType('input').props.value).toBe('300')
    expect(button('searchMetadataSave')).toBeUndefined()
  })

  it.each(['registry', 'local'] as const)('installs a %s update through the matching host action', async source => {
    const install = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const switchToNpm = vi.fn(async () => ({ ok: true as const, value: undefined }))
    const remote = {
      checkSelfUpdate: async () => ({
        ok: true,
        value: {
          current: '0.3.0',
          latest: '0.4.0',
          updateAvailable: true,
          updatable: source === 'registry',
          ...(source === 'local' ? { reason: 'local', sourcePath: '/project' } : {}),
        },
      }),
      installSelfUpdate: install,
      switchSelfToNpm: switchToNpm,
    } as unknown as CapabilityPolicyRemote
    let update!: ReturnType<typeof usePluginUpdate>
    function Harness() {
      update = usePluginUpdate(remote)
      return createElement(PluginUpdateDialog, { update, t })
    }
    await act(async () => {
      rendered = create(createElement(Harness))
    })
    act(() => update.setUpdateDialogOpen(true))
    expect(rendered!.root.findAllByProps({ role: 'dialog' })).toHaveLength(1)
    if (source === 'local') {
      act(() => button('updateSourceSteps').props.onClick())
      expect(JSON.stringify(rendered!.toJSON())).toContain('git pull')
    }
    await act(async () => {
      button(source === 'local' ? 'switchAndInstall' : 'installUpdate').props.onClick()
    })
    expect(source === 'registry' ? install : switchToNpm).toHaveBeenCalledWith('0.4.0')
    expect(source === 'registry' ? switchToNpm : install).not.toHaveBeenCalled()
    expect(update.updatePhase).toBe('done')
    expect(rendered!.root.findAllByProps({ role: 'dialog' })).toHaveLength(0)
  })
})
