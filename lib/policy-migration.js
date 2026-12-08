/** One-time conversion of legacy global rules and overrides into mode snapshots. */
import { compileSet, ruleMatches } from "./policy-rules.js";
import { emptyOverrides, validateOverrides } from "./preset-policy.js";
import { serverNameOf } from "./registry.js";
export function migrateLegacyModePolicies(modeIds, baseConfig, legacyEffectiveConfig, legacyTiers, legacyOverrides) {
    const legacyGlobal = validateOverrides(legacyOverrides[''] ?? emptyOverrides());
    const globalChoices = {
        ...legacyGlobal,
        tools: { ...Object.fromEntries(legacyTiers.tool), ...legacyGlobal.tools },
        skills: { ...Object.fromEntries(legacyTiers.skill), ...legacyGlobal.skills },
    };
    return Object.fromEntries([...modeIds].map(id => {
        const modeOverrides = validateOverrides(legacyOverrides[id] ?? emptyOverrides());
        const choices = validateOverrides(globalChoices);
        // A mode server rule used to outrank global exact choices.
        for (const name of Object.keys(choices.tools))
            if (Object.hasOwn(modeOverrides.servers, serverNameOf(name)))
                delete choices.tools[name];
        Object.assign(choices.tools, modeOverrides.tools);
        Object.assign(choices.skills, modeOverrides.skills);
        Object.assign(choices.servers, modeOverrides.servers);
        for (const kind of ['tools', 'skills']) {
            const base = compileSet(baseConfig[kind]);
            for (const name of Object.keys(choices[kind])) {
                const target = {
                    id: name,
                    name,
                    server: kind === 'tools' ? serverNameOf(name) : undefined,
                    kind: kind === 'tools' ? 'tool' : 'skill',
                    ruleKind: kind === 'tools' ? 'tool' : 'skill',
                };
                if (base.disabled.some(rule => rule.wildcard && ruleMatches(rule, target)))
                    choices[kind][name] = 'disabled';
            }
        }
        return [
            id,
            {
                tools: structuredClone(legacyEffectiveConfig.tools),
                skills: structuredClone(legacyEffectiveConfig.skills),
                choices,
            },
        ];
    }));
}
//# sourceMappingURL=policy-migration.js.map