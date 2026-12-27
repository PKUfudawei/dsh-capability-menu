import { expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { CapabilitySection } from '../src/client/CapabilitySection.tsx'
import { ModeNames } from '../src/client/mode-names.ts'
import type { CapabilitySectionProps } from '../src/client/capability-ui.ts'
import { SHARED_POLICY } from '../src/policy-defaults.ts'

vi.hoisted(() => { vi.stubGlobal('__CAPABILITY_MENU_VERSION__', 'test') })
vi.mock('../src/client/CapabilityCatalog.tsx', () => ({ CapabilityCatalog: () => null }))
vi.mock('../src/client/useCapabilityCatalog.ts', () => ({
  useCapabilityCatalog: ({ t }: CapabilitySectionProps) => ({ t, state: { status: 'loading' } }),
}))

it('edits without a session, pins across navigation and stops when the selected mode disappears', async () => {
  let ids = ['a', 'b']
  const modeNames = new ModeNames(async () => ids.map(id => ({ id })), key => key)
  let active = ''
  let navigate!: () => void
  const subscribe = () => () => {}
  const ready = { status: 'ready', remote: {} }
  const props = {
    modeNames, t: (key: string) => key, subscribeSignals: subscribe,
    remoteMount: { subscribe, getSnapshot: () => ready },
    policySaves: { subscribe, getSnapshot: () => 0, failures: [] },
    sessions: {
      subscribe: (fn: () => void) => { navigate = fn; return () => {} },
      getSnapshot: () => ({ byId: { main: { id: 'main', retainedBy: { mainView: 1 }, projectionValues: { agentPreset: active } } } }),
    },
  } as unknown as CapabilitySectionProps
  let panel!: ReactTestRenderer
  await act(async () => { panel = create(createElement(CapabilitySection, props)) })
  const choose = (value: string) => act(() => {
    panel.root.findByType('select').props.onChange({ currentTarget: { value } })
  })
  const editing = () => panel.root.findAll(node => typeof node.type === 'function' && !!node.props.preset)[0]?.props.preset
  expect(editing()).toBeUndefined()
  await choose(SHARED_POLICY)
  expect(editing()).toBe(SHARED_POLICY)
  await choose('b')
  expect(editing()).toBe('b')
  await act(async () => { active = 'a'; navigate() })
  expect(editing()).toBe('b')
  ids = ['a']
  await act(async () => { await modeNames.load() })
  expect(editing()).toBeUndefined()
  await choose('')
  expect(editing()).toBe('a')
  await act(async () => panel.unmount())
})
