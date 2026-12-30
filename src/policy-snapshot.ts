/**
 * Versioned, human-readable snapshots of one mode's explicit capability policy.
 *
 * A snapshot carries only the tier choices stored for an individual mode
 * (tools and skills). It never includes credentials, server definitions,
 * filesystem paths, diagnostics or any other unrelated state. Parsing is
 * strict: unknown fields, unsupported versions, mismatched modes and invalid
 * tiers are rejected instead of being coerced or dropped.
 *
 * This module is pure so both the host and the browser can share it and so it
 * can be unit tested without React or a DOM.
 */

export const POLICY_SNAPSHOT_SCHEMA = 'dsh-capability-menu/policy'
export const POLICY_SNAPSHOT_VERSION = 1
/** Upper bound for an imported document, in characters. */
export const POLICY_SNAPSHOT_MAX_CHARS = 1024 * 1024
/** Upper bound for the number of explicit entries in one snapshot. */
export const POLICY_SNAPSHOT_MAX_CHOICES = 4096
export const POLICY_SNAPSHOT_TIERS = ['resident', 'on-demand', 'disabled'] as const

export type PolicySnapshotTier = (typeof POLICY_SNAPSHOT_TIERS)[number]
export type PolicySnapshotKind = 'tools' | 'skills'

/** Explicit tool and skill tiers stored for one mode, grouped by capability kind. */
export interface PolicyChoiceMaps {
  tools: Record<string, PolicySnapshotTier>
  skills: Record<string, PolicySnapshotTier>
}

export interface PolicySnapshot {
  /** Identifies this document as a capability-menu policy snapshot. */
  schema: typeof POLICY_SNAPSHOT_SCHEMA
  /** Snapshot format version; bump when the shape changes. */
  version: typeof POLICY_SNAPSHOT_VERSION
  /** Version of @daweifu/capability-menu that produced the snapshot. */
  pluginVersion: string
  /** Id of the mode (preset) the choices belong to. */
  mode: string
  /** Explicit choices stored for that mode only. */
  choices: PolicyChoiceMaps
}

export type PolicySnapshotErrorCode =
  | 'too-large'
  | 'invalid-json'
  | 'invalid-shape'
  | 'unknown-field'
  | 'invalid-schema'
  | 'unsupported-version'
  | 'invalid-plugin-version'
  | 'invalid-mode'
  | 'mode-mismatch'
  | 'invalid-id'
  | 'invalid-tier'
  | 'too-many-choices'
  | 'mandatory'

/** A rejected snapshot. `detail` names the offending field, id or value. */
export class PolicySnapshotError extends Error {
  constructor(readonly code: PolicySnapshotErrorCode, readonly detail: string) {
    super(`${code}: ${detail}`)
    this.name = 'PolicySnapshotError'
  }
}

/** One explicit tier as the existing `setPolicyChoices` save path expects it. */
export interface PolicySnapshotChoice {
  kind: PolicySnapshotKind
  id: string
  tier: PolicySnapshotTier
}

export interface PolicySnapshotInput {
  pluginVersion: string
  mode: string
  choices: PolicyChoiceMaps
  /** Mandatory tools are always resident; they are omitted from the export. */
  mandatoryTools?: Iterable<string>
}

export interface PolicySnapshotOptions {
  /** Current mandatory meta tools; a snapshot that tries to change them is rejected. */
  mandatoryTools?: Iterable<string>
}

const TIER_SET: ReadonlySet<string> = new Set(POLICY_SNAPSHOT_TIERS)
const KINDS: readonly PolicySnapshotKind[] = ['tools', 'skills']
const ROOT_KEYS = ['schema', 'version', 'pluginVersion', 'mode', 'choices'] as const
const MAX_ID_LENGTH = 512
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

function fail(code: PolicySnapshotErrorCode, detail: string): never {
  throw new PolicySnapshotError(code, detail)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value) as unknown
  return prototype === Object.prototype || prototype === null
}

function isTier(value: unknown): value is PolicySnapshotTier {
  return typeof value === 'string' && TIER_SET.has(value)
}

function isValidId(id: string): boolean {
  return id.length > 0 && id.length <= MAX_ID_LENGTH && id === id.trim() && !CONTROL_CHARS.test(id)
}

function isValidLabel(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength && value === value.trim() && !CONTROL_CHARS.test(value)
}

function describeValue(value: unknown): string {
  let text: string
  if (typeof value === 'string') text = JSON.stringify(value)
  else if (value === undefined) text = 'undefined'
  else {
    try {
      text = JSON.stringify(value) ?? String(value)
    } catch {
      text = typeof value
    }
  }
  return text.length > 80 ? `${text.slice(0, 77)}...` : text
}

function compareIds([left]: readonly [string, unknown], [right]: readonly [string, unknown]): number {
  return left < right ? -1 : left > right ? 1 : 0
}

/**
 * Validate and canonicalize the `choices` object. Keys are sorted so the same
 * policy always serializes to the same bytes. `onMandatory` decides whether a
 * mandatory tool entry is silently omitted (export) or rejected (import).
 */
function normalizeChoices(value: unknown, mandatory: ReadonlySet<string>, onMandatory: 'omit' | 'reject'): PolicyChoiceMaps {
  if (!isPlainObject(value)) fail('invalid-shape', 'choices must be an object')
  for (const key of Object.keys(value)) {
    if (key !== 'tools' && key !== 'skills') fail('unknown-field', `choices.${key}`)
  }
  const result: PolicyChoiceMaps = { tools: {}, skills: {} }
  let total = 0
  for (const kind of KINDS) {
    const map = value[kind]
    if (!isPlainObject(map)) fail('invalid-shape', `choices.${kind} must be an object`)
    const entries: [string, PolicySnapshotTier][] = []
    for (const [id, tier] of Object.entries(map)) {
      if (!isValidId(id)) fail('invalid-id', `${kind}: ${describeValue(id)}`)
      if (!isTier(tier)) fail('invalid-tier', `${kind}.${id}: ${describeValue(tier)}`)
      if (kind === 'tools' && mandatory.has(id)) {
        if (onMandatory === 'reject') fail('mandatory', id)
        continue
      }
      entries.push([id, tier])
    }
    total += entries.length
    if (total > POLICY_SNAPSHOT_MAX_CHOICES) fail('too-many-choices', `more than ${POLICY_SNAPSHOT_MAX_CHOICES} entries`)
    entries.sort(compareIds)
    // Object.fromEntries defines own data properties, so an id such as
    // `__proto__` is stored as a plain entry instead of changing the prototype.
    result[kind] = Object.fromEntries(entries)
  }
  return result
}

/** Build a canonical snapshot from the current mode's stored choices. */
export function createPolicySnapshot(input: PolicySnapshotInput): PolicySnapshot {
  if (!isValidLabel(input.pluginVersion, 64)) fail('invalid-plugin-version', describeValue(input.pluginVersion))
  if (!isValidLabel(input.mode, 200)) fail('invalid-mode', describeValue(input.mode))
  return {
    schema: POLICY_SNAPSHOT_SCHEMA,
    version: POLICY_SNAPSHOT_VERSION,
    pluginVersion: input.pluginVersion,
    mode: input.mode,
    choices: normalizeChoices(input.choices, new Set(input.mandatoryTools ?? []), 'omit'),
  }
}

/** Serialize a snapshot as readable, deterministic JSON with a trailing newline. */
export function serializePolicySnapshot(snapshot: PolicySnapshot): string {
  const canonical = createPolicySnapshot({
    pluginVersion: snapshot.pluginVersion,
    mode: snapshot.mode,
    choices: snapshot.choices,
  })
  return `${JSON.stringify(canonical, null, 2)}\n`
}

/**
 * Strictly parse and validate a snapshot for `expectedMode`.
 *
 * Throws {@link PolicySnapshotError} for anything that is not a well-formed
 * version-1 snapshot for the current mode. Never mutates any state.
 */
export function parsePolicySnapshot(text: string, expectedMode: string, options: PolicySnapshotOptions = {}): PolicySnapshot {
  if (typeof text !== 'string') fail('invalid-shape', 'snapshot must be text')
  if (text.length > POLICY_SNAPSHOT_MAX_CHARS) fail('too-large', `snapshot exceeds ${POLICY_SNAPSHOT_MAX_CHARS} characters`)
  if (text.trim().length === 0) fail('invalid-json', 'snapshot is empty')
  let value: unknown
  try {
    value = JSON.parse(text) as unknown
  } catch {
    fail('invalid-json', 'snapshot is not valid JSON')
  }
  if (!isPlainObject(value)) fail('invalid-shape', 'snapshot must be a JSON object')
  for (const key of Object.keys(value)) {
    if (!(ROOT_KEYS as readonly string[]).includes(key)) fail('unknown-field', key)
  }
  for (const key of ROOT_KEYS) {
    if (!Object.hasOwn(value, key)) fail('invalid-shape', `missing field: ${key}`)
  }
  if (value.schema !== POLICY_SNAPSHOT_SCHEMA) fail('invalid-schema', `expected ${JSON.stringify(POLICY_SNAPSHOT_SCHEMA)}`)
  if (value.version !== POLICY_SNAPSHOT_VERSION) fail('unsupported-version', `expected ${POLICY_SNAPSHOT_VERSION}`)
  if (!isValidLabel(value.pluginVersion, 64)) fail('invalid-plugin-version', describeValue(value.pluginVersion))
  if (!isValidLabel(value.mode, 200)) fail('invalid-mode', describeValue(value.mode))
  if (!isValidLabel(expectedMode, 200)) fail('invalid-mode', 'current mode is not available')
  if (value.mode !== expectedMode) fail('mode-mismatch', value.mode)
  return {
    schema: POLICY_SNAPSHOT_SCHEMA,
    version: POLICY_SNAPSHOT_VERSION,
    pluginVersion: value.pluginVersion,
    mode: value.mode,
    choices: normalizeChoices(value.choices, new Set(options.mandatoryTools ?? []), 'reject'),
  }
}

/**
 * Flatten a snapshot into the ordered `PolicyChoice[]` accepted by the existing
 * `setPolicyChoices` RPC / `PolicySaveQueue`. Mandatory tools are rejected.
 */
export function snapshotToChoices(snapshot: PolicySnapshot, options: PolicySnapshotOptions = {}): PolicySnapshotChoice[] {
  const choices = normalizeChoices(snapshot.choices, new Set(options.mandatoryTools ?? []), 'reject')
  const result: PolicySnapshotChoice[] = []
  for (const kind of KINDS) {
    for (const [id, tier] of Object.entries(choices[kind])) result.push({ kind, id, tier })
  }
  return result
}
