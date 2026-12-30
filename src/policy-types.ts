/** Current per-mode policy contract, shared by the host and browser. */
export const CAPABILITY_TIERS = ['resident', 'on-demand', 'disabled'] as const
export type CapabilityClass = (typeof CAPABILITY_TIERS)[number]
export const DEFAULT_META_TOOLS = ['meta_search', 'meta_invoke'] as const
export type PolicyKind = 'tools' | 'skills'
export interface PolicyChoices {
  tools: Record<string, CapabilityClass>
  skills: Record<string, CapabilityClass>
}
export interface PolicyEdit { kind: PolicyKind; id: string; tier: CapabilityClass }
export interface PolicyBatch { preset: string; changes: PolicyEdit[] }
export interface SkillSyncPreview {
  source: string
  targets: { preset: string; changes: { id: string; before: CapabilityClass; after: CapabilityClass }[]; skipped: string[]; counts: Record<CapabilityClass, number> }[]
  /** A changed policy or catalog requires another preview. */
  revision: string
}
export const emptyChoices = (): PolicyChoices => ({ tools: {}, skills: {} })
export function assertMode(preset: string): void {
  if (typeof preset !== 'string' || !preset.trim() || preset !== preset.trim()) throw new Error('An individual mode is required')
}
export function validateEdit(change: PolicyEdit): void {
  if (!change || !['tools', 'skills'].includes(change.kind) || typeof change.id !== 'string' || !change.id.trim()
    || !CAPABILITY_TIERS.includes(change.tier)) throw new Error('Invalid policy change')
}
export function validateChoices(value: unknown): PolicyChoices {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid policy choices')
  const result = emptyChoices()
  for (const key of Object.keys(value)) if (key !== 'tools' && key !== 'skills') throw new Error(`Unknown policy field: ${key}`)
  for (const kind of ['tools', 'skills'] as const) {
    const map = (value as Record<string, unknown>)[kind]
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error(`Invalid ${kind} choices`)
    for (const [id, tier] of Object.entries(map)) {
      validateEdit({ kind, id, tier: tier as CapabilityClass })
      Object.defineProperty(result[kind], id, { value: tier, enumerable: true, writable: true, configurable: true })
    }
  }
  return result
}
