import { describe, expect, it } from 'vitest'
import {
  POLICY_SNAPSHOT_MAX_CHARS,
  POLICY_SNAPSHOT_MAX_CHOICES,
  POLICY_SNAPSHOT_SCHEMA,
  POLICY_SNAPSHOT_VERSION,
  PolicySnapshotError,
  createPolicySnapshot,
  parsePolicySnapshot,
  serializePolicySnapshot,
  snapshotToChoices,
  type PolicyChoiceMaps,
  type PolicySnapshot,
} from '../src/policy-snapshot.ts'

const PLUGIN_VERSION = '0.4.1'

function snapshot(overrides: Partial<PolicySnapshot> = {}): PolicySnapshot {
  return {
    schema: POLICY_SNAPSHOT_SCHEMA,
    version: POLICY_SNAPSHOT_VERSION,
    pluginVersion: PLUGIN_VERSION,
    mode: 'cordis',
    choices: {
      tools: { 'mcp__gh__create': 'on-demand', bash: 'resident' },
      skills: { writing: 'disabled' },
    },
    ...overrides,
  }
}

/** A JSON text with one root field replaced, for strict-validation cases. */
function textWith(patch: Record<string, unknown>): string {
  return JSON.stringify({ ...snapshot(), ...patch })
}

function expectCode(action: () => unknown, code: string, detail?: string | RegExp): void {
  let caught: unknown
  try {
    action()
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(PolicySnapshotError)
  const error = caught as PolicySnapshotError
  expect(error.code).toBe(code)
  if (detail instanceof RegExp) expect(error.detail).toMatch(detail)
  else if (detail !== undefined) expect(error.detail).toBe(detail)
}

describe('policy snapshot · serialization', () => {
  it('builds a versioned, readable snapshot with sorted choices and no unrelated fields', () => {
    const created = createPolicySnapshot({
      pluginVersion: PLUGIN_VERSION,
      mode: 'cordis',
      choices: {
        tools: { zeta: 'disabled', alpha: 'resident', 'meta_search': 'resident' },
        skills: { writing: 'on-demand', review: 'resident' },
      },
      mandatoryTools: ['meta_search'],
    })
    expect(created).toEqual({
      schema: POLICY_SNAPSHOT_SCHEMA,
      version: POLICY_SNAPSHOT_VERSION,
      pluginVersion: PLUGIN_VERSION,
      mode: 'cordis',
      choices: {
        tools: { alpha: 'resident', zeta: 'disabled' },
        skills: { review: 'resident', writing: 'on-demand' },
      },
    })
    const text = serializePolicySnapshot(created)
    expect(text.endsWith('\n')).toBe(true)
    expect(text).toContain('\n  "schema": "dsh-capability-menu/policy",\n')
    // Only the documented keys are ever emitted: no servers, credentials, paths or diagnostics.
    expect(JSON.parse(text)).toEqual(created)
    expect(text).not.toMatch(/servers|credential|token|secret|path|apiKey/i)
    // Deterministic regardless of the order choices were collected in.
    const reordered = createPolicySnapshot({
      pluginVersion: PLUGIN_VERSION,
      mode: 'cordis',
      choices: {
        tools: { alpha: 'resident', zeta: 'disabled', 'meta_search': 'resident' },
        skills: { review: 'resident', writing: 'on-demand' },
      },
      mandatoryTools: ['meta_search'],
    })
    expect(serializePolicySnapshot(reordered)).toBe(text)
  })

  it('round-trips through parse and flattens to the ordered save-path choices', () => {
    const created = createPolicySnapshot({
      pluginVersion: PLUGIN_VERSION,
      mode: 'cordis',
      choices: {
        tools: { bash: 'on-demand', 'mcp__gh__create': 'resident' },
        skills: { writing: 'disabled' },
      },
    })
    const parsed = parsePolicySnapshot(serializePolicySnapshot(created), 'cordis')
    expect(parsed).toEqual(created)
    expect(snapshotToChoices(parsed)).toEqual([
      { kind: 'tools', id: 'bash', tier: 'on-demand' },
      { kind: 'tools', id: 'mcp__gh__create', tier: 'resident' },
      { kind: 'skills', id: 'writing', tier: 'disabled' },
    ])
  })

  it('keeps an own __proto__ entry as an ordinary id instead of touching the prototype', () => {
    const text = `{"schema":"${POLICY_SNAPSHOT_SCHEMA}","version":1,"pluginVersion":"0.4.1","mode":"cordis","choices":{"tools":{"__proto__":"disabled","bash":"resident"},"skills":{}}}`
    const parsed = parsePolicySnapshot(text, 'cordis')
    expect(Object.getPrototypeOf(parsed.choices.tools)).toBe(Object.prototype)
    expect(Object.getOwnPropertyDescriptor(parsed.choices.tools, '__proto__')?.value).toBe('disabled')
    expect(Object.keys(parsed.choices.tools)).toEqual(['__proto__', 'bash'])
    expect(snapshotToChoices(parsed)).toContainEqual({ kind: 'tools', id: '__proto__', tier: 'disabled' })
  })

  it('rejects invalid labels when creating a snapshot', () => {
    expectCode(() => createPolicySnapshot({ pluginVersion: '', mode: 'cordis', choices: { tools: {}, skills: {} } }), 'invalid-plugin-version')
    expectCode(() => createPolicySnapshot({ pluginVersion: '0.4.1', mode: ' ', choices: { tools: {}, skills: {} } }), 'invalid-mode')
    expectCode(() => createPolicySnapshot({ pluginVersion: '0.4.1', mode: 'cordis', choices: { tools: { bad: 'always' as never }, skills: {} } }), 'invalid-tier')
  })
})

describe('policy snapshot · strict validation', () => {
  it('rejects malformed documents', () => {
    expectCode(() => parsePolicySnapshot('', 'cordis'), 'invalid-json')
    expectCode(() => parsePolicySnapshot('   ', 'cordis'), 'invalid-json')
    expectCode(() => parsePolicySnapshot('{not json', 'cordis'), 'invalid-json')
    expectCode(() => parsePolicySnapshot('[]', 'cordis'), 'invalid-shape')
    expectCode(() => parsePolicySnapshot('"text"', 'cordis'), 'invalid-shape')
    expectCode(() => parsePolicySnapshot('null', 'cordis'), 'invalid-shape')
    expectCode(() => parsePolicySnapshot('x'.repeat(POLICY_SNAPSHOT_MAX_CHARS + 1), 'cordis'), 'too-large')
  })

  it('requires every documented field and rejects missing ones', () => {
    for (const key of ['schema', 'version', 'pluginVersion', 'mode', 'choices']) {
      const value: Record<string, unknown> = { ...snapshot() }
      delete value[key]
      expectCode(() => parsePolicySnapshot(JSON.stringify(value), 'cordis'), 'invalid-shape', new RegExp(key))
    }
    expectCode(() => parsePolicySnapshot(textWith({ choices: null }), 'cordis'), 'invalid-shape')
    expectCode(() => parsePolicySnapshot(textWith({ choices: { tools: {} } }), 'cordis'), 'invalid-shape')
    expectCode(() => parsePolicySnapshot(textWith({ choices: { tools: [], skills: {} } }), 'cordis'), 'invalid-shape')
  })

  it('rejects unknown root and choices fields instead of dropping them', () => {
    expectCode(() => parsePolicySnapshot(textWith({ overrides: {} }), 'cordis'), 'unknown-field', 'overrides')
    expectCode(() => parsePolicySnapshot(textWith({ credentials: { token: 'x' } }), 'cordis'), 'unknown-field', 'credentials')
    expectCode(() => parsePolicySnapshot(textWith({ paths: [] }), 'cordis'), 'unknown-field', 'paths')
    expectCode(() => parsePolicySnapshot(textWith({ choices: { tools: {}, skills: {}, servers: {} } }), 'cordis'), 'unknown-field', 'choices.servers')
    expectCode(() => parsePolicySnapshot(textWith({ choices: { tools: { bash: { tier: 'resident' } }, skills: {} } }), 'cordis'), 'invalid-tier', /tools\.bash/)
  })

  it('rejects a wrong schema or an unsupported version', () => {
    expectCode(() => parsePolicySnapshot(textWith({ schema: 'other-plugin/policy' }), 'cordis'), 'invalid-schema')
    expectCode(() => parsePolicySnapshot(textWith({ schema: 1 }), 'cordis'), 'invalid-schema')
    for (const version of [2, 0, '1', 1.5, null]) {
      expectCode(() => parsePolicySnapshot(textWith({ version }), 'cordis'), 'unsupported-version')
    }
    // JSON cannot carry undefined: a missing field is a shape error instead.
    expectCode(() => parsePolicySnapshot(textWith({ version: undefined }), 'cordis'), 'invalid-shape', /version/)
  })

  it('rejects bad plugin versions and modes', () => {
    for (const pluginVersion of ['', '  0.4.1', '0.4.1\n', 7, null]) {
      expectCode(() => parsePolicySnapshot(textWith({ pluginVersion }), 'cordis'), 'invalid-plugin-version')
    }
    expectCode(() => parsePolicySnapshot(textWith({ mode: '' }), 'cordis'), 'invalid-mode')
    expectCode(() => parsePolicySnapshot(textWith({ mode: ' cordis' }), 'cordis'), 'invalid-mode')
    expectCode(() => parsePolicySnapshot(textWith({ mode: 42 }), 'cordis'), 'invalid-mode')
    expectCode(() => parsePolicySnapshot(serializePolicySnapshot(snapshot()), ''), 'invalid-mode')
  })

  it('rejects a snapshot for a different mode and names that mode', () => {
    const text = serializePolicySnapshot(snapshot({ mode: 'minimal' }))
    expectCode(() => parsePolicySnapshot(text, 'cordis'), 'mode-mismatch', 'minimal')
    expect(parsePolicySnapshot(text, 'minimal').mode).toBe('minimal')
  })

  it('rejects bad tiers and invalid capability ids', () => {
    for (const tier of ['always', 'default', 'on_demand', 'Resident', '', null, 1, ['resident'], { tier: 'resident' }]) {
      const text = textWith({ choices: { tools: { bash: tier }, skills: {} } })
      expectCode(() => parsePolicySnapshot(text, 'cordis'), 'invalid-tier', /tools\.bash/)
    }
    for (const id of ['', ' ', ' bash', 'bash ', 'bad\nid', 'bad\u0000id', 'x'.repeat(513)]) {
      const text = textWith({ choices: { tools: {}, skills: { [id]: 'resident' } } })
      expectCode(() => parsePolicySnapshot(text, 'cordis'), 'invalid-id')
    }
  })

  it('rejects mandatory tools on import and ignores them on export', () => {
    const text = serializePolicySnapshot(snapshot())
    expectCode(() => parsePolicySnapshot(text, 'cordis', { mandatoryTools: ['bash'] }), 'mandatory', 'bash')
    expectCode(() => snapshotToChoices(snapshot(), { mandatoryTools: ['bash'] }), 'mandatory', 'bash')
    const created = createPolicySnapshot({
      pluginVersion: PLUGIN_VERSION,
      mode: 'cordis',
      choices: { tools: { bash: 'disabled', grep: 'on-demand' }, skills: {} },
      mandatoryTools: ['bash'],
    })
    expect(created.choices.tools).toEqual({ grep: 'on-demand' })
  })

  it('caps the number of explicit choices', () => {
    const tools: Record<string, string> = {}
    for (let i = 0; i <= POLICY_SNAPSHOT_MAX_CHOICES; i++) tools[`tool-${i}`] = 'resident'
    const text = textWith({ choices: { tools, skills: {} } })
    expectCode(() => parsePolicySnapshot(text, 'cordis'), 'too-many-choices')
  })

  it('does not mutate its input when validating', () => {
    const choices: PolicyChoiceMaps = {
      tools: { zeta: 'disabled', alpha: 'resident' },
      skills: { writing: 'on-demand' },
    }
    const frozen = Object.freeze({ tools: Object.freeze({ ...choices.tools }), skills: Object.freeze({ ...choices.skills }) })
    const created = createPolicySnapshot({ pluginVersion: PLUGIN_VERSION, mode: 'cordis', choices: frozen })
    expect(Object.keys(choices.tools)).toEqual(['zeta', 'alpha'])
    expect(Object.keys(created.choices.tools)).toEqual(['alpha', 'zeta'])
    const parsed = parsePolicySnapshot(serializePolicySnapshot(created), 'cordis')
    expect(parsed.choices).not.toBe(frozen)
  })
})
