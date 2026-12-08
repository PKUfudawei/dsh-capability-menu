export const DEFAULT_META_TOOLS = ['meta_search', 'meta_invoke'];
/**
 * Convert a user-facing rule string into a normalized {@link PolicyRule}.
 * - `server:<name>` → server-targeted rule (`target: 'server'`).
 * - `server:<name>:*` → server-targeted glob over that server's tools.
 * - contains `*` → glob (target `id`).
 * - otherwise → literal exact name.
 */
export function parseRule(rule) {
    const trimmed = rule.trim();
    const serverPrefix = 'server:';
    if (trimmed.startsWith(serverPrefix)) {
        const rest = trimmed.slice(serverPrefix.length);
        // `server:<name>:*` → glob over the whole server.
        if (rest.endsWith(':*')) {
            return { wildcard: true, pattern: rest.slice(0, -2), target: 'server', kind: 'tool' };
        }
        return { wildcard: false, pattern: rest, target: 'server', kind: 'tool' };
    }
    return {
        wildcard: trimmed.includes('*'),
        pattern: trimmed,
        target: 'id',
    };
}
/** Compile a `*`-glob into a RegExp (escaped, `*` → `.*`). */
export function compileGlob(pattern) {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*');
    return new RegExp(`^${escaped}$`);
}
/** Compile a {@link CapabilitySetConfig} into fast-matchable rules. */
export function compileSet(set = {}) {
    return {
        resident: (set.resident ?? []).map(parseRule),
        onDemand: (set['on-demand'] ?? []).map(parseRule),
        disabled: (set.disabled ?? []).map(parseRule),
    };
}
export function ruleMatches(rule, target) {
    if (rule.kind !== undefined && rule.kind !== target.ruleKind)
        return false;
    if (rule.target === 'id') {
        if (!rule.wildcard) {
            // An exact rule matches the full id OR the bare name (e.g. `debugging`
            // matches a skill named `debugging`, `bash` matches the harness-native
            // tool `bash` whose public name is its bare name).
            return rule.pattern === target.id || rule.pattern === target.name;
        }
        return compileGlob(rule.pattern).test(target.id);
    }
    // server-targeted
    if (target.server === undefined)
        return false;
    if (!rule.wildcard)
        return rule.pattern === target.server;
    return compileGlob(rule.pattern).test(target.server);
}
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
export function classify(compiled, target, metaTools = DEFAULT_META_TOOLS) {
    const meta = metaTools instanceof Set ? metaTools : new Set(metaTools);
    const id = target.id;
    // metaTools can never be On-demand/Disabled for tools.
    if (target.kind === 'tool' && meta.has(id))
        return 'resident';
    for (const rule of compiled.disabled) {
        if (!rule.wildcard && ruleMatches(rule, target))
            return 'disabled';
    }
    for (const rule of compiled.disabled) {
        if (rule.wildcard && ruleMatches(rule, target))
            return 'disabled';
    }
    for (const rule of compiled.resident) {
        if (!rule.wildcard && ruleMatches(rule, target))
            return 'resident';
    }
    for (const rule of compiled.onDemand) {
        if (!rule.wildcard && ruleMatches(rule, target))
            return 'on-demand';
    }
    for (const rule of compiled.resident) {
        if (rule.wildcard && ruleMatches(rule, target))
            return 'resident';
    }
    for (const rule of compiled.onDemand) {
        if (rule.wildcard && ruleMatches(rule, target))
            return 'on-demand';
    }
    return 'resident';
}
/** True when any rule in the list matches the target (used for fail-loud validation). */
export function anyRuleMatches(rules, target) {
    return rules.some(rule => ruleMatches(rule, target));
}
//# sourceMappingURL=policy-rules.js.map