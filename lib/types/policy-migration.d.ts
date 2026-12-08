import type { Config } from './policy.ts';
import type { ModePolicy, TierState } from './policy-state.ts';
import { type PolicyOverrides } from './preset-policy.ts';
export declare function migrateLegacyModePolicies(modeIds: Iterable<string>, baseConfig: Config, legacyEffectiveConfig: Config, legacyTiers: TierState, legacyOverrides: Record<string, PolicyOverrides>): Record<string, ModePolicy>;
//# sourceMappingURL=policy-migration.d.ts.map