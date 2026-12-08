/** Compatibility journal for the pre-mode updateConfig API. */
import type { Context } from '@deepseek-ai/cordis'
import type { CapabilityKind } from './registry.ts'
import type { CapabilityClass } from './policy-rules.ts'
import type { Config } from './policy.ts'
import { writeTierState } from './policy-state.ts'

/** The three classes, in the order the effective rule lists use. */
const TIER_KEYS = ['resident', 'on-demand', 'disabled'] as const

/** One set config's three lists as writable arrays (non-string entries dropped). */
const tierLists = (set: unknown): Record<CapabilityClass, string[]> => {
  const record = set !== null && typeof set === 'object' && !Array.isArray(set) ? (set as Record<string, unknown>) : {}
  const lists = { resident: [], 'on-demand': [], disabled: [] } as Record<CapabilityClass, string[]>
  for (const tier of TIER_KEYS) {
    const raw = record[tier]
    lists[tier] = Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string') : []
  }
  return lists
}

/** `name → class` for one set config, so two views can be compared per id. */
const classByName = (set: unknown): Map<string, CapabilityClass> => {
  const map = new Map<string, CapabilityClass>()
  const lists = tierLists(set)
  for (const tier of TIER_KEYS) {
    for (const name of lists[tier]) map.set(name, tier)
  }
  return map
}

/** Record the ids whose class differs between two set configs. */
const recordMoves = (previousSet: unknown, nextSet: unknown, moves: Map<string, CapabilityClass>): void => {
  const previous = classByName(previousSet)
  for (const [name, tier] of classByName(nextSet)) {
    if (previous.get(name) !== tier) moves.set(name, tier)
  }
}

/** Apply `id → class` moves to one set's own lists, leaving other entries alone. */
export const applyTierMoves = (
  set: unknown,
  moves: ReadonlyMap<string, CapabilityClass>,
): Record<CapabilityClass, string[]> => {
  const lists = tierLists(set)
  for (const [name, tier] of moves) {
    for (const key of TIER_KEYS) lists[key] = lists[key].filter(entry => entry !== name)
    lists[tier] = [...lists[tier], name]
  }
  return lists
}

export function createLegacyTierPersistence(ctx: Context, stateFile: string, persistDebounceMs: number) {
  /** UI tier moves are kept outside the watched patch while patch rules remain the base. */
  let persistTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * Tier moves this instance made, per capability kind: id → the class the
   * operator put it in. Persisting merges only these moves into the latest
   * state file, leaving other changes alone.
   *
   * Writing the whole in-memory rule set would lose edits by another instance.
   */
  const movedTiers: Record<CapabilityKind, Map<string, CapabilityClass>> = {
    tool: new Map(),
    skill: new Map(),
  }

  /** Serialize writes so a later click cannot race an earlier state rewrite. */
  let persistInFlight: Promise<void> = Promise.resolve()

  /** Write validated moves into the state file, when they differ from disk. */
  const writeTiers = async (): Promise<void> => {
    if (stateFile.length === 0) return
    const toolMoves = new Map(movedTiers.tool)
    const skillMoves = new Map(movedTiers.skill)
    try {
      const written = await writeTierState(stateFile, { tool: toolMoves, skill: skillMoves })
      // A no-op means another writer already landed these moves. Retire only
      // the snapshot just handled: a click made during the disk write stays
      // queued for the next serialized write.
      for (const [name, tier] of toolMoves) if (movedTiers.tool.get(name) === tier) movedTiers.tool.delete(name)
      for (const [name, tier] of skillMoves) if (movedTiers.skill.get(name) === tier) movedTiers.skill.delete(name)
      if (written) ctx.logger.info(`capability-policy: persisted tier rules to ${stateFile}`)
    } catch (error) {
      ctx.logger.warn(`capability-policy: cannot persist tier rules to ${stateFile}: ${String(error)}`)
    }
  }

  const persistTiers = (): Promise<void> => {
    persistInFlight = persistInFlight.then(writeTiers)
    return persistInFlight
  }

  const schedulePersistTiers = (): void => {
    if (stateFile.length === 0) return
    if (persistTimer !== undefined) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      persistTimer = undefined
      void persistTiers()
    }, persistDebounceMs)
  }

  // Flush a pending write on teardown, including when an unrelated patch edit
  // reloads the plugin. Cordis awaits the disposer before mounting its successor.
  ctx.effect(
    () => async () => {
      if (persistTimer !== undefined) {
        clearTimeout(persistTimer)
        persistTimer = undefined
        await persistTiers()
      } else await persistInFlight
      if (movedTiers.tool.size > 0 || movedTiers.skill.size > 0) await persistTiers()
    },
    'capability-menu-policy: flush tier persistence',
  )

  return {
    recordChanges(previous: Pick<Config, 'tools' | 'skills'>, next: Pick<Config, 'tools' | 'skills'>): void {
      recordMoves(previous.tools, next.tools, movedTiers.tool)
      recordMoves(previous.skills, next.skills, movedTiers.skill)
      schedulePersistTiers()
    },
  }
}
