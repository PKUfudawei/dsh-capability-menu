/** Compatibility journal for the pre-mode updateConfig API. */
import type { Context } from '@deepseek-ai/cordis';
import type { CapabilityClass } from './policy-rules.ts';
import type { Config } from './policy.ts';
/** Apply `id → class` moves to one set's own lists, leaving other entries alone. */
export declare const applyTierMoves: (set: unknown, moves: ReadonlyMap<string, CapabilityClass>) => Record<CapabilityClass, string[]>;
export declare function createLegacyTierPersistence(ctx: Context, stateFile: string, persistDebounceMs: number): {
    recordChanges(previous: Pick<Config, "tools" | "skills">, next: Pick<Config, "tools" | "skills">): void;
};
//# sourceMappingURL=legacy-tier-persistence.d.ts.map