/** Current per-mode policy contract, shared by the host and browser. */
export const CAPABILITY_TIERS = ['resident', 'on-demand', 'disabled'];
export const DEFAULT_META_TOOLS = ['meta_search', 'meta_invoke'];
export const emptyChoices = () => ({ tools: {}, skills: {} });
export function assertMode(preset) {
    if (typeof preset !== 'string' || !preset.trim() || preset !== preset.trim())
        throw new Error('An individual mode is required');
}
export function validateEdit(change) {
    if (!change || !['tools', 'skills'].includes(change.kind) || typeof change.id !== 'string' || !change.id.trim()
        || !CAPABILITY_TIERS.includes(change.tier))
        throw new Error('Invalid policy change');
}
export function validateChoices(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid policy choices');
    const result = emptyChoices();
    for (const key of Object.keys(value))
        if (key !== 'tools' && key !== 'skills')
            throw new Error(`Unknown policy field: ${key}`);
    for (const kind of ['tools', 'skills']) {
        const map = value[kind];
        if (!map || typeof map !== 'object' || Array.isArray(map))
            throw new Error(`Invalid ${kind} choices`);
        for (const [id, tier] of Object.entries(map)) {
            validateEdit({ kind, id, tier: tier });
            Object.defineProperty(result[kind], id, { value: tier, enumerable: true, writable: true, configurable: true });
        }
    }
    return result;
}
//# sourceMappingURL=policy-types.js.map