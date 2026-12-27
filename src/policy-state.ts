/** Persistent menu choices, kept outside dsh's watched patch files. */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rmdir, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { emptyOverrides, validateOverrides, type PolicyOverrides } from './preset-policy.ts'
import type { CapabilityClass, CapabilitySetConfig } from './policy.ts'
import { SHARED_POLICY, defaultTier, type PolicyEdit, type InheritedChoices } from './policy-defaults.ts'
import { serverNameOf } from './registry.ts'

/** Independent mode policy. Rules are a frozen legacy migration snapshot. */
export interface ModePolicy {
  /** Frozen legacy rules used when no explicit mode choice applies. */
  tools?: CapabilitySetConfig
  skills?: CapabilitySetConfig
  /** Live mode choices override the migration snapshot; the two need not match. */
  choices: PolicyOverrides
  /** Explicit inheritance bypasses frozen legacy rules for these entries. */
  inherit?: InheritedChoices
  /** Independent snapshot retained when removing the experimental shared defaults. */
  fallback?: PolicyOverrides
}

export interface TierState {
  readonly tool: Map<string, CapabilityClass>
  readonly skill: Map<string, CapabilityClass>
}

export interface SearchState {
  readonly summaryMaxChars?: number
  readonly descriptions: Map<string, string>
}

export interface MenuState {
  readonly tiers: TierState
  readonly search: SearchState
  readonly overrides?: Record<string, PolicyOverrides>
  readonly modes?: Record<string, ModePolicy>
  readonly defaults?: PolicyOverrides
}

function emptyState(): MenuState {
  return {
    tiers: { tool: new Map(), skill: new Map() },
    search: { descriptions: new Map() },
  }
}

function object(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`)
  }
  return value as Record<string, unknown>
}

function parseTierMap(value: unknown, key: string): Map<string, CapabilityClass> {
  if (value === undefined) return new Map()
  const entries = Object.entries(object(value, key))
  for (const [name, tier] of entries) {
    if (name.length === 0 || (tier !== 'resident' && tier !== 'on-demand' && tier !== 'disabled')) {
      throw new Error(`${key} contains an invalid tier for ${JSON.stringify(name)}`)
    }
  }
  return new Map(entries as [string, CapabilityClass][])
}

function parseSearch(value: unknown): SearchState {
  if (value === undefined) return { descriptions: new Map() }
  const record = object(value, 'search state')
  const limit = record['summaryMaxChars']
  if (limit !== undefined && (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 20)) {
    throw new Error('search.summaryMaxChars must be an integer of at least 20')
  }
  const descriptions = new Map<string, string>()
  if (record['descriptions'] !== undefined) {
    for (const [key, description] of Object.entries(object(record['descriptions'], 'search.descriptions'))) {
      if (!/^(tool|skill):.+/.test(key) || typeof description !== 'string' || description.trim().length === 0) {
        throw new Error(`search.descriptions contains an invalid entry for ${JSON.stringify(key)}`)
      }
      descriptions.set(key, description.trim())
    }
  }
  return { ...(limit !== undefined ? { summaryMaxChars: limit as number } : {}), descriptions }
}

function parseMenuState(source: string): MenuState {
  const record = object(JSON.parse(source) as unknown, 'menu state')
  if (![1, 2, 3, 4, 5, 6].includes(record['version'] as number)) throw new Error('unsupported menu state version')
  const modes = Number(record['version']) >= 4 ? Object.fromEntries(Object.entries(object(record['modes'] ?? {}, 'modes')).map(([id, raw]) => {
    const row = object(raw, 'mode policy')
    for (const kind of ['tools', 'skills']) {
      if (row[kind] === undefined) continue
      for (const [tier, rules] of Object.entries(object(row[kind], kind))) {
        if (!['resident', 'on-demand', 'disabled'].includes(tier) || !Array.isArray(rules) || rules.some(rule => typeof rule !== 'string')) throw new Error('Invalid mode rules')
      }
    }
    const inherit = row['inherit'] === undefined ? undefined : object(row['inherit'], 'inherit')
    if (inherit) for (const kind of ['tools', 'skills']) {
      if (!Array.isArray(inherit[kind]) || inherit[kind].some((id: unknown) => typeof id !== 'string' || !id.trim())) throw new Error('Invalid inherited choices')
    }
    return [id, { tools: row['tools'], skills: row['skills'], choices: validateOverrides(row['choices']), inherit,
      fallback: row['fallback'] === undefined ? undefined : validateOverrides(row['fallback']),
    } as ModePolicy]
  })) : undefined
  return {
    modes,
    defaults: record['version'] === 5 ? validateOverrides(record['defaults'] ?? emptyOverrides()) : undefined,
    overrides: Object.fromEntries(Object.entries(object(record['overrides'] ?? {}, 'overrides')).map(([key, value]) => [key, validateOverrides(value)])),
    tiers: {
      tool: parseTierMap(record['tools'], 'tools'),
      skill: parseTierMap(record['skills'], 'skills'),
    },
    search: record['version'] !== 1 ? parseSearch(record['search']) : { descriptions: new Map() },
  }
}

/** Missing files mean no UI choices; malformed files fail instead of losing edits. */
export async function readMenuState(file: string): Promise<MenuState> {
  let source: string
  try {
    source = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyState()
    throw error
  }
  return parseMenuState(source)
}

export async function readTierState(file: string): Promise<TierState> {
  return (await readMenuState(file)).tiers
}

/** Old registry storage: `_settings` plus `tool:id` / `skill:id` objects. */
function parseLegacySearch(source: string): SearchState {
  const record = object(JSON.parse(source) as unknown, 'legacy search metadata')
  const settings = record['_settings']
  const limit = settings !== null && typeof settings === 'object' && !Array.isArray(settings)
    ? (settings as Record<string, unknown>)['summaryMaxChars'] : undefined
  const descriptions = new Map<string, string>()
  for (const [key, value] of Object.entries(record)) {
    if (!/^(tool|skill):.+/.test(key) || value === null || typeof value !== 'object' || Array.isArray(value)) continue
    const description = (value as Record<string, unknown>)['description']
    if (typeof description === 'string' && description.trim().length > 0) descriptions.set(key, description.trim())
  }
  return {
    ...(typeof limit === 'number' && Number.isSafeInteger(limit) && limit >= 20 ? { summaryMaxChars: limit } : {}),
    descriptions,
  }
}

/** A short-lived cross-process lock prevents policy and registry writes from clobbering each other. */
async function withStateLock<T>(file: string, action: () => Promise<T>): Promise<T> {
  await mkdir(dirname(file), { recursive: true })
  const lock = `${file}.lock`
  const deadline = Date.now() + 10_000
  while (true) {
    try {
      await mkdir(lock)
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      const age = await stat(lock).then(info => Date.now() - info.mtimeMs, () => 0)
      if (age > 30_000) await rmdir(lock).catch(() => undefined)
      if (Date.now() >= deadline) throw new Error(`timed out waiting for menu state lock: ${lock}`)
      await new Promise(resolve => setTimeout(resolve, 25))
    }
  }
  try {
    return await action()
  } finally {
    await rmdir(lock)
  }
}

async function replaceState(file: string, state: MenuState): Promise<void> {
  const content = JSON.stringify({
    version: state.defaults ? 5 : state.modes ? 6 : 3,
    ...(state.defaults ? { defaults: state.defaults } : {}),
    ...(state.modes ? { modes: state.modes } : {}),
    overrides: state.overrides ?? {},
    tools: Object.fromEntries(state.tiers.tool),
    skills: Object.fromEntries(state.tiers.skill),
    search: {
      ...(state.search.summaryMaxChars !== undefined ? { summaryMaxChars: state.search.summaryMaxChars } : {}),
      descriptions: Object.fromEntries([...state.search.descriptions].sort(([a], [b]) => a.localeCompare(b))),
    },
  }, null, 2) + '\n'
  const temporary = `${file}.tmp-${randomUUID()}`
  try {
    await writeFile(temporary, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
    await rename(temporary, file)
  } catch (error) {
    await unlink(temporary).catch(() => undefined)
    throw error
  }
}

/** Migrate once under the same lock used for menu writes. */
export async function initializeModePolicies(file: string, modes: Record<string, ModePolicy>): Promise<Record<string, ModePolicy>> {
  return withStateLock(file, async () => {
    const state = await readMenuState(file)
    if (state.modes) return state.modes
    await replaceState(file, { ...state, modes })
    return modes
  })
}

export async function writeModeChoices(file: string, preset: string, changes: { kind: 'tools' | 'skills'; id: string; tier: CapabilityClass }[]): Promise<ModePolicy> {
  return withStateLock(file, async () => {
    const state = await readMenuState(file)
    const modes = { ...state.modes }
    const mode = Object.hasOwn(modes, preset) ? modes[preset]! : { choices: emptyOverrides() }
    const next = { ...mode, choices: validateOverrides(mode.choices) }
    for (const { kind, id, tier } of changes) Object.defineProperty(next.choices[kind], id, { value: tier, enumerable: true, writable: true, configurable: true })
    Object.defineProperty(modes, preset, { value: next, enumerable: true, writable: true, configurable: true })
    await replaceState(file, { ...state, modes })
    return next
  })
}

/** Apply one management transaction in memory; caller publishes only after persistence. */
export function editPolicies(state: MenuState, batches: { preset: string; changes: PolicyEdit[] }[]): MenuState {
  const modes = { ...state.modes }
  for (const { preset, changes } of batches) {
    if (!preset.trim() || preset === SHARED_POLICY) throw new Error('Select an individual mode')
    const prior = Object.hasOwn(modes, preset) ? modes[preset]! : { choices: emptyOverrides() }
    const mode: ModePolicy = { ...prior, choices: validateOverrides(prior.choices) }
    for (const { kind, id, tier } of changes) {
      if (kind === 'servers' || tier === null) throw new Error('An explicit tool or skill tier is required')
      Object.defineProperty(mode.choices[kind], id, { value: tier, enumerable: true, configurable: true, writable: true })
    }
    Object.defineProperty(modes, preset, { value: mode, enumerable: true, configurable: true, writable: true })
  }
  return { ...state, modes }
}

/** Freeze v5 defaults into existing modes only. Future modes have no fallback. */
export function freezeSharedDefaults(state: MenuState, modeIds: readonly string[]): MenuState {
  if (!state.defaults) return state
  const modes = { ...state.modes }
  for (const id of new Set([...Object.keys(modes), ...modeIds])) {
    if (id === SHARED_POLICY) continue
    const old = Object.hasOwn(modes, id) ? modes[id]! : { choices: emptyOverrides() }
    const { inherit, ...rest } = old
    const choices = validateOverrides(old.choices)
    const fallback = validateOverrides(state.defaults)
    for (const kind of ['tools', 'skills'] as const) for (const name of inherit?.[kind] ?? []) {
      if (!Object.hasOwn(choices[kind], name)) Object.defineProperty(choices[kind], name, {
        value: defaultTier(fallback, kind === 'tools' ? 'tool' : 'skill', name, serverNameOf(name)) ?? 'resident', enumerable: true, configurable: true, writable: true,
      })
    }
    Object.defineProperty(modes, id, { value: { ...rest, choices, fallback }, enumerable: true, configurable: true, writable: true })
  }
  delete modes[SHARED_POLICY]
  return { ...state, modes, defaults: undefined }
}

export async function migrateSharedDefaults(file: string, modeIds: readonly string[]): Promise<MenuState> {
  return withStateLock(file, async () => {
    const state = await readMenuState(file)
    if (!state.defaults) return state
    const backup = `${file}.before-sync-only.json`
    try { await writeFile(backup, await readFile(file), { flag: 'wx', mode: 0o600 }) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
    const next = freezeSharedDefaults(state, modeIds)
    await replaceState(file, next)
    return next
  })
}

/** All selected modes commit with one atomic rename. */
export async function writePolicyBatch(file: string, batches: { preset: string; changes: PolicyEdit[] }[]): Promise<MenuState> {
  return withStateLock(file, async () => {
    const next = editPolicies(await readMenuState(file), batches)
    await replaceState(file, next)
    return next
  })
}

/** Merge the old search file once, then move it aside as a backup. */
export async function migrateLegacySearchState(file: string, legacyFile: string): Promise<boolean> {
  if (file.length === 0 || legacyFile.length === 0 || file === legacyFile) return false
  let source: string
  try {
    source = await readFile(legacyFile, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
  const legacy = parseLegacySearch(source)
  return withStateLock(file, async () => {
    const state = await readMenuState(file)
    // Tier edits may have upgraded a version 1 file to version 2 with an empty
    // search section. That still needs the legacy descriptions imported.
    const alreadySaved = state.search.summaryMaxChars !== undefined || state.search.descriptions.size > 0
    if (!alreadySaved) await replaceState(file, { ...state, search: legacy })
    // A second process might have edited the old file while we waited for the
    // lock. Preserve that newer source for a later migration attempt.
    if (await readFile(legacyFile, 'utf8').catch(() => undefined) === source) {
      await rename(legacyFile, `${legacyFile}.migrated-${randomUUID()}.bak`).catch(error => {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      })
    }
    return !alreadySaved
  })
}

/** Merge only this instance's tier moves with the latest file. */
export async function writeTierState(file: string, moves: TierState): Promise<boolean> {
  if (moves.tool.size === 0 && moves.skill.size === 0) return false
  return withStateLock(file, async () => {
    const state = await readMenuState(file)
    let changed = false
    for (const kind of ['tool', 'skill'] as const) {
      for (const [name, tier] of moves[kind]) {
        if (state.tiers[kind].get(name) === tier) continue
        state.tiers[kind].set(name, tier)
        changed = true
      }
    }
    if (changed) await replaceState(file, state)
    return changed
  })
}

/** Change one search field without replacing tier or unrelated search choices. */
export async function writeSearchState(
  file: string,
  change: { readonly summaryMaxChars?: number; readonly description?: { readonly key: string; readonly value?: string } },
): Promise<void> {
  await withStateLock(file, async () => {
    const state = await readMenuState(file)
    const search: SearchState = {
      summaryMaxChars: change.summaryMaxChars ?? state.search.summaryMaxChars,
      descriptions: new Map(state.search.descriptions),
    }
    if (change.description !== undefined) {
      if (change.description.value === undefined) search.descriptions.delete(change.description.key)
      else search.descriptions.set(change.description.key, change.description.value)
    }
    const newLimit = change.summaryMaxChars
    if (newLimit !== undefined) {
      const tooLong = [...search.descriptions].find(([, value]) => value.length > newLimit)
      if (tooLong !== undefined) throw new Error(`已有检索描述超过 ${newLimit} 个字符：${tooLong[0]}`)
    } else if (change.description?.value !== undefined && search.summaryMaxChars !== undefined
      && change.description.value.length > search.summaryMaxChars) {
      throw new Error(`检索描述不能超过 ${search.summaryMaxChars} 个字符`)
    }
    await replaceState(file, { ...state, search })
  })
}

/** Compatibility writes for callers without a mode; never used by the menu. */
export async function writeLegacyGlobalChoices(file: string, changes: { kind: 'tools' | 'skills' | 'servers'; id: string; tier: CapabilityClass | null }[]): Promise<void> {
  await withStateLock(file, async () => {
    const state = await readMenuState(file)
    const overrides = { ...state.overrides }
    const current = validateOverrides(overrides[''] ?? emptyOverrides())
    for (const change of changes) {
      if (change.kind !== 'servers') state.tiers[change.kind === 'tools' ? 'tool' : 'skill'].delete(change.id)
      if (change.tier === null) delete current[change.kind][change.id]
      else Object.defineProperty(current[change.kind], change.id, { value: change.tier, enumerable: true, configurable: true, writable: true })
    }
    Object.defineProperty(overrides, '', { value: current, enumerable: true, configurable: true, writable: true })
    await replaceState(file, { ...state, overrides })
  })
}
