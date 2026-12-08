/** One-time conversion of legacy global rules and overrides into mode snapshots. */
import { compileSet, ruleMatches } from './policy-rules.ts'
import type { Config } from './policy.ts'
import type { ModePolicy, TierState } from './policy-state.ts'
import { emptyOverrides, validateOverrides, type PolicyOverrides } from './preset-policy.ts'
import { serverNameOf } from './registry.ts'

export function migrateLegacyModePolicies(
  modeIds: Iterable<string>,
  baseConfig: Config,
  legacyEffectiveConfig: Config,
  legacyTiers: TierState,
  legacyOverrides: Record<string, PolicyOverrides>,
): Record<string, ModePolicy> {
  const legacyGlobal = validateOverrides(legacyOverrides[''] ?? emptyOverrides())
  const globalChoices = {
    ...legacyGlobal,
    tools: { ...Object.fromEntries(legacyTiers.tool), ...legacyGlobal.tools },
    skills: { ...Object.fromEntries(legacyTiers.skill), ...legacyGlobal.skills },
  }
  return Object.fromEntries(
    [...modeIds].map(id => {
      const modeOverrides = validateOverrides(legacyOverrides[id] ?? emptyOverrides())
      const choices = validateOverrides(globalChoices)
      // A mode server rule used to outrank global exact choices.
      for (const name of Object.keys(choices.tools))
        if (Object.hasOwn(modeOverrides.servers, serverNameOf(name))) delete choices.tools[name]
      Object.assign(choices.tools, modeOverrides.tools)
      Object.assign(choices.skills, modeOverrides.skills)
      Object.assign(choices.servers, modeOverrides.servers)
      for (const kind of ['tools', 'skills'] as const) {
        const base = compileSet(baseConfig[kind])
        for (const name of Object.keys(choices[kind])) {
          const target = {
            id: name,
            name,
            server: kind === 'tools' ? serverNameOf(name) : undefined,
            kind: kind === 'tools' ? ('tool' as const) : ('skill' as const),
            ruleKind: kind === 'tools' ? ('tool' as const) : ('skill' as const),
          }
          if (base.disabled.some(rule => rule.wildcard && ruleMatches(rule, target))) choices[kind][name] = 'disabled'
        }
      }
      return [
        id,
        {
          tools: structuredClone(legacyEffectiveConfig.tools),
          skills: structuredClone(legacyEffectiveConfig.skills),
          choices,
        },
      ]
    }),
  )
}
