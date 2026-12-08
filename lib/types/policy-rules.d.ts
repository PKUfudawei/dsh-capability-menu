/** Pure capability rule parsing and precedence; no host or persistence lifecycle. */
import type { CapabilityKind } from './registry.ts';
/**
 * Canonical policy classes, mirroring the registry's `CapabilityKind`.
 *
 * - `resident`: the capability is on the dsh-native exposure surface — tools in
 *   the step's request `tools` payload, skills in the
 *   `<available_skills>` catalog — so the model can call/load it single-hop.
 * - `on-demand`: absent from the native surface but discoverable in the
 *   persistent meta registry; the model reaches it via `meta_search` then
 *   `meta_invoke` (catalog-resident, load/execute on demand).
 * - `disabled`: neither resident nor discoverable nor executable.
 */
export type CapabilityClass = 'resident' | 'on-demand' | 'disabled';
/**
 * A single classify rule: an exact name or a `*`-glob pattern.
 * A pattern matches a capability id (`mcp__<server>__<raw>`, a native tool
 * name, or a bare skill name) or a server name (`server:<name>`).
 */
export interface PolicyRule {
    /** Whether the rule is a literal exact name (`*` free) or a glob pattern. */
    readonly wildcard: boolean;
    /** The normalized pattern/literal this rule represents. */
    readonly pattern: string;
    /** When non-empty, this rule only applies to the given capability kind. */
    readonly kind?: CapabilityKind;
    /** When `'server'`, the pattern is matched against the server name only. */
    readonly target: 'id' | 'server';
}
/**
 * Per-kind explicit configuration. `resident`/`on-demand`/`disabled` are
 * ordered lists of exact-name / glob rules. Empty lists mean "nothing
 * explicitly classified", so the default (`resident`) applies.
 */
export interface CapabilitySetConfig {
    /** Explicitly-Resident rule list (exact name or glob). */
    resident?: string[];
    /** Explicitly-On-demand rule list (exact name or glob). */
    'on-demand'?: string[];
    /** Explicitly-Disabled rule list (exact name or glob); wins over everything. */
    disabled?: string[];
}
export declare const DEFAULT_META_TOOLS: readonly ["meta_search", "meta_invoke"];
/**
 * Convert a user-facing rule string into a normalized {@link PolicyRule}.
 * - `server:<name>` → server-targeted rule (`target: 'server'`).
 * - `server:<name>:*` → server-targeted glob over that server's tools.
 * - contains `*` → glob (target `id`).
 * - otherwise → literal exact name.
 */
export declare function parseRule(rule: string): PolicyRule;
/** Compile a `*`-glob into a RegExp (escaped, `*` → `.*`). */
export declare function compileGlob(pattern: string): RegExp;
/** A compiled rule set for one capability kind. */
export interface CompiledCapabilityRules {
    readonly resident: readonly PolicyRule[];
    readonly onDemand: readonly PolicyRule[];
    readonly disabled: readonly PolicyRule[];
}
/** Compile a {@link CapabilitySetConfig} into fast-matchable rules. */
export declare function compileSet(set?: CapabilitySetConfig): CompiledCapabilityRules;
/** Candidate fields a rule is matched against. */
export interface MatchTarget {
    /** Capability id: `mcp__<server>__<raw>`, a native tool name, or a bare skill name. */
    readonly id: string;
    /** Model-facing name (for skills it equals the id; for MCP tools the public `mcp__...` name). */
    readonly name: string;
    /** Server name for tools; undefined for skills. */
    readonly server?: string;
    /** Capability kind. */
    readonly kind: CapabilityKind;
    /** Rule kind the candidates belong to (mirrors `kind` for tool/skill rule sets). */
    readonly ruleKind: CapabilityKind;
}
export declare function ruleMatches(rule: PolicyRule, target: MatchTarget): boolean;
/**
 * Classify a capability against compiled rules. Priority (hit stops the walk):
 * disabled-exact > disabled-wildcard > resident-exact > on-demand-exact >
 * resident-wildcard > on-demand-wildcard > default (resident). `disabled` is a
 * control decision, so it beats an explicit `resident` rule. Within
 * resident/on-demand an exact name beats a wildcard, so the management UI can
 * pin a single capability to a class even when a broader wildcard rule says
 * otherwise (e.g. `tools.resident: ['mcp__gongfeng__*']` must not silently win
 * over an explicit per-tool `on-demand` rule).
 */
export declare function classify(compiled: CompiledCapabilityRules, target: MatchTarget, metaTools?: ReadonlySet<string> | readonly string[]): CapabilityClass;
/** True when any rule in the list matches the target (used for fail-loud validation). */
export declare function anyRuleMatches(rules: readonly PolicyRule[], target: MatchTarget): boolean;
//# sourceMappingURL=policy-rules.d.ts.map