import { symbols } from '@deepseek-ai/cordis';
// Cordis returns a new proxy for each service read. Keep one wrapper per
// backing service; the most recent live policy controls declarations.
const installations = new WeakMap();
function backingTools(tools) {
    return tools[symbols.original] ?? tools;
}
export function getUnfilteredToolSchemas(tools, scope) {
    const target = backingTools(tools);
    const state = installations.get(target);
    return state ? state.read.call(target, scope) : tools.getAll(scope);
}
export function installToolAdmission(ctx, isAdmitted) {
    const target = backingTools(ctx.tools);
    let state = installations.get(target);
    if (!state) {
        const read = target.getAll;
        if (typeof read !== 'function')
            return false;
        const previous = Object.getOwnPropertyDescriptor(target, 'getAll');
        const policies = new Set();
        const wrapped = function (scope) {
            const all = read.call(this, scope);
            if (!scope || typeof scope !== 'object' || !('id' in scope))
                return all;
            const admit = [...policies].at(-1);
            return admit ? all.filter(tool => admit(tool.name, scope)) : all;
        };
        target.getAll = wrapped;
        const restore = () => {
            if (target.getAll !== wrapped)
                return;
            if (previous)
                Object.defineProperty(target, 'getAll', previous);
            else
                Reflect.deleteProperty(target, 'getAll');
        };
        state = { read, policies, restore };
        installations.set(target, state);
    }
    const policy = (name, agent) => {
        try {
            return isAdmitted(name, agent);
        }
        catch (error) {
            ctx.logger.warn(`capability-policy: omitting ${name} after admission failure: ${String(error)}`);
            return false;
        }
    };
    state.policies.add(policy);
    ctx.effect(() => () => {
        if (!state.policies.delete(policy) || state.policies.size)
            return;
        state.restore();
        installations.delete(target);
    }, 'capability-menu-policy: restore tool admission');
    return true;
}
//# sourceMappingURL=tool-admission.js.map