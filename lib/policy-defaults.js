/** Reserved management scope, never a real agent preset. */
export const SHARED_POLICY = '@capability-menu/defaults';
export function defaultTier(defaults, kind, name, server) {
    const exact = defaults[kind === 'tool' ? 'tools' : 'skills'];
    if (Object.hasOwn(exact, name))
        return exact[name];
    if (kind === 'tool' && Object.hasOwn(defaults.servers, server))
        return defaults.servers[server];
}
//# sourceMappingURL=policy-defaults.js.map