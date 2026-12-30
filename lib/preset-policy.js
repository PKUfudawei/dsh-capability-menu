export function presetOf(ctx, context) {
    if (typeof context === 'string')
        return context || undefined;
    if (!context)
        return;
    const presets = ctx.get('agentPresets');
    // The registry reads committed selections; a cleared selection must not
    // fall back to the session's original header.
    if (presets?.presetForSession)
        return presets.presetForSession(context.session) ?? undefined;
    return context.session?.header.agentPreset;
}
//# sourceMappingURL=preset-policy.js.map