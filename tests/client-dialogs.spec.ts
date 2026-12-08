import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import type { CapabilityPolicyRemote, CatalogDocs } from '../src/client/catalog-client.ts'
import { CatalogDocsDialog, useCatalogDocs } from '../src/client/CatalogDocsDialog.tsx'
import { PluginUpdateDialog, usePluginUpdate } from '../src/client/PluginUpdateDialog.tsx'

vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({ Button: 'button' }))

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
      return createElement(CatalogDocsDialog, { catalog, t })
    }
    await act(async () => {
      rendered = create(createElement(Harness))
    })
    await act(async () => {
      await catalog.openCatalogDocs()
    })
    expect(JSON.stringify(rendered!.toJSON())).toContain('mode: standard')
    act(() => button('catalogOnDemand').props.onClick())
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
