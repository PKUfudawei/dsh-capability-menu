/** Atomic, cross-process persistence for the current mode policy schema. */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rmdir, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { assertMode, emptyChoices, validateChoices, validateEdit, type PolicyChoices, type PolicyBatch } from './policy-types.ts'
import { validateSearchSettings, type SearchSettingsData } from './search-settings-snapshot.ts'

export const MENU_STATE_VERSION = 7
export interface ModePolicy { choices: PolicyChoices }
export interface SearchState {
  readonly summaryMaxChars?: number
  readonly descriptions: Map<string, string>
}
export interface MenuState {
  readonly search: SearchState
  readonly modes: Record<string, ModePolicy>
}
export function emptyState(): MenuState {
  return { modes: {}, search: { descriptions: new Map() } }
}
function object(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object`)
  return value as Record<string, unknown>
}
function onlyKeys(record: Record<string, unknown>, allowed: string[]): void {
  for (const key of Object.keys(record)) if (!allowed.includes(key)) throw new Error(`Unknown menu state field: ${key}`)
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
  if (record.version !== MENU_STATE_VERSION) throw new Error(`Unsupported menu state version; expected ${MENU_STATE_VERSION}. Use a new stateFile or move the old file aside; automatic migration is not supported.`)
  onlyKeys(record, ['version', 'modes', 'search'])
  const modes = Object.fromEntries(Object.entries(object(record.modes, 'modes')).map(([id, raw]) => {
    assertMode(id)
    const row = object(raw, 'mode policy')
    onlyKeys(row, ['choices'])
    return [id, { choices: validateChoices(row.choices) }]
  }))
  return { modes, search: parseSearch(record.search) }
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
    version: MENU_STATE_VERSION,
    modes: state.modes,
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

/** Apply a whole transaction without mutating the original state. */
export function editPolicies(state: MenuState, batches: PolicyBatch[]): MenuState {
  if (!Array.isArray(batches)) throw new Error('Invalid policy batch')
  const modes = { ...state.modes }
  for (const { preset, changes } of batches) {
    assertMode(preset)
    if (!Array.isArray(changes)) throw new Error('Invalid policy changes')
    const choices = Object.hasOwn(modes, preset) ? validateChoices(modes[preset]!.choices) : emptyChoices()
    for (const change of changes) {
      validateEdit(change)
      Object.defineProperty(choices[change.kind], change.id, { value: change.tier, enumerable: true, configurable: true, writable: true })
    }
    Object.defineProperty(modes, preset, { value: { choices }, enumerable: true, configurable: true, writable: true })
  }
  return { ...state, modes }
}

/** All selected modes commit with one atomic rename, preserving concurrent search edits. */
export async function writePolicyBatch(file: string, batches: PolicyBatch[]): Promise<MenuState> {
  return withStateLock(file, async () => {
    const next = editPolicies(await readMenuState(file), batches)
    await replaceState(file, next)
    return next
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

/** Merge an imported search backup in one transaction with the current state. */
export async function mergeSearchSettings(file: string, input: SearchSettingsData): Promise<SearchState> {
  const settings = validateSearchSettings(input)
  return withStateLock(file, async () => {
    const state = await readMenuState(file)
    const descriptions = new Map(state.search.descriptions)
    for (const [key, text] of Object.entries(settings.descriptions)) descriptions.set(key, text)
    const tooLong = [...descriptions].find(([, text]) => text.length > settings.summaryMaxChars)
    if (tooLong) throw new Error(`Search description exceeds ${settings.summaryMaxChars} characters: ${tooLong[0]}`)
    const search = { summaryMaxChars: settings.summaryMaxChars, descriptions }
    await replaceState(file, { ...state, search })
    return search
  })
}
