/** Portable backup of the global search description settings. */
export const SEARCH_SETTINGS_SCHEMA = 'dsh-capability-menu/search-settings'
export const SEARCH_SETTINGS_VERSION = 1
export const SEARCH_SETTINGS_MAX_CHARS = 1024 * 1024
export const SEARCH_SETTINGS_MAX_ENTRIES = 4096

export interface SearchSettingsData {
  summaryMaxChars: number
  descriptions: Record<string, string>
}

export interface SearchSettingsSnapshot extends SearchSettingsData {
  schema: typeof SEARCH_SETTINGS_SCHEMA
  version: typeof SEARCH_SETTINGS_VERSION
}

export class SearchSettingsSnapshotError extends Error {
  constructor(readonly code: string, readonly detail: string) {
    super(`${code}: ${detail}`)
    this.name = 'SearchSettingsSnapshotError'
  }
}

function fail(code: string, detail: string): never {
  throw new SearchSettingsSnapshotError(code, detail)
}

function object(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('invalid-shape', label)
  return value as Record<string, unknown>
}

/** Validate both browser input and the host's RPC payload. */
export function validateSearchSettings(value: unknown): SearchSettingsData {
  const input = object(value, 'search settings')
  for (const key of Object.keys(input)) {
    if (!['summaryMaxChars', 'descriptions'].includes(key)) fail('unknown-field', key)
  }
  const limit = input.summaryMaxChars
  if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 20) fail('invalid-limit', String(limit))
  const source = object(input.descriptions, 'descriptions')
  const entries = Object.entries(source)
  if (entries.length > SEARCH_SETTINGS_MAX_ENTRIES) fail('too-many-entries', String(entries.length))
  const descriptions: Record<string, string> = {}
  for (const [key, text] of entries.sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^(tool|skill):[^\u0000-\u001f\u007f]+$/.test(key) || key.length > 520 || key !== key.trim()) fail('invalid-id', key)
    if (typeof text !== 'string' || !text.trim() || text !== text.trim() || text.length > limit) fail('invalid-description', key)
    Object.defineProperty(descriptions, key, { value: text, enumerable: true, writable: true, configurable: true })
  }
  return { summaryMaxChars: limit, descriptions }
}

export function createSearchSettingsSnapshot(value: SearchSettingsData): SearchSettingsSnapshot {
  return { schema: SEARCH_SETTINGS_SCHEMA, version: SEARCH_SETTINGS_VERSION, ...validateSearchSettings(value) }
}

export function serializeSearchSettingsSnapshot(value: SearchSettingsSnapshot): string {
  return `${JSON.stringify(createSearchSettingsSnapshot({
    summaryMaxChars: value.summaryMaxChars, descriptions: value.descriptions,
  }), null, 2)}\n`
}

export function parseSearchSettingsSnapshot(text: string): SearchSettingsSnapshot {
  if (typeof text !== 'string' || text.length > SEARCH_SETTINGS_MAX_CHARS) fail('too-large', 'search settings file')
  let parsed: unknown
  try { parsed = JSON.parse(text) as unknown } catch { fail('invalid-json', 'search settings file') }
  const input = object(parsed, 'search settings file')
  for (const key of Object.keys(input)) {
    if (!['schema', 'version', 'summaryMaxChars', 'descriptions'].includes(key)) fail('unknown-field', key)
  }
  if (input.schema !== SEARCH_SETTINGS_SCHEMA) fail('invalid-schema', String(input.schema))
  if (input.version !== SEARCH_SETTINGS_VERSION) fail('unsupported-version', String(input.version))
  return createSearchSettingsSnapshot({ summaryMaxChars: input.summaryMaxChars as number,
    descriptions: input.descriptions as Record<string, string> })
}
