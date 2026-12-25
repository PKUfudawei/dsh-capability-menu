var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
import { symbols } from '@deepseek-ai/cordis';
import { projectToolSchema } from '@deepseek-ai/dsh-tools';
import { createPtcAdmission, isHybridRoot, isManagedScope } from "./ptc-admission.js";
// Cordis returns a new proxy for each service read. Keep one wrapper per
// backing service; the most recent live policy controls declarations.
const installations = new WeakMap();
function backingTools(tools) {
    return tools[symbols.original] ?? tools;
}
export function getUnfilteredToolSchemas(tools, scope) {
    const target = backingTools(tools);
    const state = installations.get(target);
    const native = state ? state.read.call(target, scope) : tools.getAll(scope);
    if (!state)
        return native;
    // PTC roots expose only run_code through tools.getAll/get. Their program
    // bindings are the real tool catalog, so append them without duplicates.
    const bindings = state.ptc.rawSyntax(scope);
    if (bindings.length === 0)
        return native;
    const seen = new Set(native.map(tool => tool.name));
    const extra = bindings.filter(tool => tool && typeof tool.name === 'string' && !seen.has(tool.name));
    return extra.length === 0 ? native : [...native, ...extra];
}
/** Resolve a PTC program binding that tools.get(name, agent) cannot see. */
export function getPtcToolBinding(tools, scope, name) {
    const state = installations.get(backingTools(tools));
    return state ? state.ptc.rawDefinition(scope, name) : undefined;
}
/**
 * A preset that hides a PTC registry behind a plain facade (dsh-flash-presets)
 * renders its `tools:sdk` section from the closure, so wrapping the facade's
 * `bindings()` cannot change that text. Re-render it from the facade's raw
 * bindings and the current admission set. Native PTC roots are skipped: their
 * `renderSdk()` already goes through the wrapped `bindings()`.
 */
function installHybridSdkFilter(ctx, state) {
    if (typeof ctx.on !== 'function' || typeof ctx.get !== 'function')
        return;
    ctx.on('system-prompt/assemble', async (_assembly, context, next) => {
        const resolved = await next();
        if (!resolved || !Array.isArray(resolved.sections))
            return resolved;
        const ctxInfo = context;
        const agent = ctxInfo.toolStep?.agent ?? ctxInfo.scope;
        if (!isManagedScope(agent))
            return resolved;
        let root;
        try {
            const service = ctx.tools;
            root = service.selectBaseRoot?.(agent);
        }
        catch {
            return resolved;
        }
        if (!isHybridRoot(root))
            return resolved;
        const raw = state.ptc.rawSyntax(agent);
        if (raw.length === 0)
            return resolved;
        const admit = [...state.policies].at(-1);
        const admitted = admit ? raw.filter(definition => admit(definition.name, agent)) : raw;
        if (admitted.length === raw.length)
            return resolved;
        let format;
        try {
            format = ctx.get('ptcRuntime')?.programFormat;
        }
        catch {
            format = undefined;
        }
        if (typeof format !== 'string')
            return resolved;
        let text;
        try {
            const specifier = '@deepseek-ai/dsh-tool-registry-ptc';
            const renderer = await import(__rewriteRelativeImportExtension(specifier));
            if (typeof renderer.renderToolsSdk !== 'function')
                throw new Error('PTC SDK renderer is unavailable');
            text = renderer.renderToolsSdk(admitted.map(definition => ({
                ...projectToolSchema(definition, false),
                output: definition.output.schema,
            })), format);
        }
        catch (error) {
            ctx.logger.warn(`capability-policy: cannot filter PTC SDK; original SDK retained: ${String(error)}`);
            return resolved;
        }
        let touched = false;
        const sections = resolved.sections.map(section => {
            if (section?.name !== 'tools:sdk' || typeof section.text !== 'string' || section.text.length === 0)
                return section;
            touched = true;
            return { ...section, text };
        });
        return touched ? { ...resolved, sections } : resolved;
    });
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
            // A preset can mount or replace its root after policy installation.
            // Attach before declarations/SDK rendering, without relying on catalog refresh.
            state?.ptc.discover(scope);
            const all = read.call(this, scope);
            if (!isManagedScope(scope))
                return all;
            const admit = [...policies].at(-1);
            // run_code is the sole model entry into PTC and is never a managed
            // capability; never let a policy make the whole program unreachable.
            return admit ? all.filter(tool => tool.name === 'run_code' || admit(tool.name, scope)) : all;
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
        state = {
            read,
            policies,
            restore,
            ptc: createPtcAdmission(target, (name, agent) => {
                const admit = [...policies].at(-1);
                return admit ? admit(name, agent) : true;
            }, message => ctx.logger.warn(message)),
        };
        installations.set(target, state);
        installHybridSdkFilter(ctx, state);
        state.ptc.discover(undefined);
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
        state.ptc.restore();
        state.restore();
        installations.delete(target);
    }, 'capability-menu-policy: restore tool admission');
    return true;
}
//# sourceMappingURL=tool-admission.js.map