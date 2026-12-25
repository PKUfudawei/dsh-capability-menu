/**
 * PTC program bindings are not returned by `ctx.tools.getAll(agent)` or
 * `ctx.tools.get(name, agent)`: the selected root only exposes `run_code`.
 * This adapter projects the root's live bindings through capability-menu's
 * admission policy without changing the public capability-menu UI or policy.
 *
 * Local patch for capability-menu 0.4.0 on DSH 0.3.0-rc.4. The upstream hook
 * points are checked defensively so native (non-PTC) presets keep working.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
const forwarding = new AsyncLocalStorage();
/** Match capability-menu's existing definition of a scoped caller. */
export function isManagedScope(scope) {
    return scope !== null && typeof scope === 'object' && 'id' in scope;
}
/** Structural check for the program registry used by the `ptc` root. */
export function isPtcRoot(root) {
    return root !== null && typeof root === 'object'
        && typeof root.bindings === 'function'
        && typeof root.binding === 'function'
        && typeof root.renderSdk === 'function';
}
/**
 * A preset may mount its own PTC registry inside a closure and select a plain
 * facade as root (dsh-flash-presets does this). Such a facade exposes
 * `bindings()` but not `binding()` / `renderSdk()`; its SDK text is rendered
 * from the closure, so admission has to filter `tools:sdk` separately.
 */
export function isHybridRoot(root) {
    return root !== null && typeof root === 'object'
        && typeof root.bindings === 'function'
        && !isPtcRoot(root);
}
/**
 * Authorize a direct one-call forward from meta_invoke while it runs through
 * the PTC registry's own pipeline. The bypass is scoped to this root and this
 * async execution only; model-authored programs still use the filtered view.
 */
export function runWithPtcForward(root, fn) {
    return forwarding.run(root, fn);
}
/**
 * @param target backing ToolsService (the unproxied Cordis service)
 * @param getAdmit current policy
 * @param warn logger adapter
 */
export function createPtcAdmission(target, getAdmit, warn) {
    /** root instance -> raw methods and caches */
    const roots = new Map();
    const service = target;
    function admit(name, agent) {
        try {
            return getAdmit(name, agent) === true;
        }
        catch (error) {
            warn(`capability-policy: omitting PTC binding ${name} after admission failure: ${String(error)}`);
            return false;
        }
    }
    function findRoot(scope) {
        if (typeof service.selectBaseRoot !== 'function')
            return undefined;
        try {
            const root = service.selectBaseRoot(scope);
            return isPtcRoot(root) || isHybridRoot(root) ? root : undefined;
        }
        catch {
            // No root selected for this scope (for example before mount).
            return undefined;
        }
    }
    function rememberDeep(rec, list) {
        if (list.some(def => def !== null && typeof def === 'object' && def.name === 'deep_ptc_tools')) {
            rec.deepMode = true;
        }
    }
    function isDeep(rec, scope) {
        if (rec.deepMode === true)
            return true;
        try {
            const list = rec.rawBindings.call(rec.root, scope, undefined);
            if (Array.isArray(list) && list.some(def => def !== null && typeof def === 'object' && def.name === 'deep_ptc_tools')) {
                rec.deepMode = true;
                return true;
            }
        }
        catch {
            // Fall through: without a positive signal keep original identity.
        }
        return false;
    }
    /**
     * Deep PTC deliberately hides "external" bindings from its initial SDK and
     * quarantines failures. A resident:true wrapper tells its public
     * staysResident() check that capability-menu has already made the tier
     * decision. Wrappers are cached per raw definition for reference stability.
     * Native PTC roots never see this wrapper.
     */
    function decorate(rec, definition) {
        let wrapped = rec.wrappers.get(definition);
        if (wrapped === undefined) {
            wrapped = { ...definition, resident: true };
            rec.wrappers.set(definition, wrapped);
        }
        return wrapped;
    }
    function ensure(root) {
        const existing = roots.get(root);
        if (existing !== undefined)
            return existing;
        const rawBindings = root.bindings;
        if (typeof rawBindings !== 'function')
            return undefined;
        const ownBindingMethod = typeof root.binding === 'function' ? root.binding : undefined;
        const rawBinding = ownBindingMethod !== undefined
            ? (name, scope, toolStep) => ownBindingMethod.call(root, name, scope, toolStep)
            : (name, scope) => rawBindings.call(root, scope, undefined).find(definition => definition.name === name);
        const ownBindings = Object.getOwnPropertyDescriptor(root, 'bindings');
        const ownBinding = Object.getOwnPropertyDescriptor(root, 'binding');
        const rec = {
            root, rawBindings, rawBinding, ownBindings, ownBinding,
            steps: new WeakMap(), wrappers: new WeakMap(), deepMode: undefined,
        };
        const wrappedBindings = function (scope, toolStep) {
            return listBindings(rec, scope, toolStep);
        };
        const wrappedBinding = function (name, scope, toolStep) {
            return getBinding(rec, name, scope, toolStep);
        };
        rec.wrappedBindings = wrappedBindings;
        roots.set(root, rec);
        try {
            Object.defineProperty(root, 'bindings', {
                value: wrappedBindings, configurable: true, writable: true,
            });
            if (ownBindingMethod !== undefined) {
                rec.wrappedBinding = wrappedBinding;
                Object.defineProperty(root, 'binding', {
                    value: wrappedBinding, configurable: true, writable: true,
                });
            }
        }
        catch (error) {
            roots.delete(root);
            warn(`capability-policy: cannot attach PTC binding admission: ${String(error)}`);
            return undefined;
        }
        return rec;
    }
    function listBindings(rec, scope, toolStep) {
        let raw;
        try {
            raw = rec.rawBindings.call(rec.root, scope, toolStep);
        }
        catch (error) {
            warn(`capability-policy: cannot read PTC bindings: ${String(error)}`);
            return [];
        }
        rememberDeep(rec, raw);
        if (forwarding.getStore() === rec.root) {
            // During an authorized meta_invoke forward, guards in the same async
            // context (notably Deep PTC's guard) must still see the target and its
            // resident marker.
            return rec.deepMode === true || isDeep(rec, scope) ? raw.map(def => decorate(rec, def)) : raw;
        }
        const agent = toolStep?.agent ?? scope;
        if (!isManagedScope(agent))
            return raw;
        if (toolStep !== undefined && toolStep !== null) {
            // Pin one admitted set per model step, just like PTC pins its own
            // declarations for that step. A toggle takes effect on the next step.
            let cached = rec.steps.get(toolStep);
            if (cached === undefined) {
                const names = new Set();
                const admitted = [];
                for (const definition of raw) {
                    if (admit(definition.name, agent)) {
                        names.add(definition.name);
                        admitted.push(definition);
                    }
                }
                const deep = rec.deepMode === true || isDeep(rec, agent);
                cached = {
                    names,
                    decorated: deep ? admitted.map(def => decorate(rec, def)) : admitted,
                };
                rec.steps.set(toolStep, cached);
            }
            return cached.decorated;
        }
        const admitted = raw.filter(def => admit(def.name, agent));
        return isDeep(rec, agent) ? admitted.map(def => decorate(rec, def)) : admitted;
    }
    function getBinding(rec, name, scope, toolStep) {
        let raw;
        try {
            raw = rec.rawBinding.call(rec.root, name, scope, toolStep);
        }
        catch (error) {
            warn(`capability-policy: cannot resolve PTC binding ${name}: ${String(error)}`);
            return undefined;
        }
        if (raw === undefined)
            return undefined;
        const agent = toolStep?.agent ?? scope;
        if (forwarding.getStore() === rec.root) {
            // Authorized meta_invoke forward. Keep the resident marker so Deep PTC's
            // guard does not quarantine an on-demand failure.
            return (rec.deepMode === true || isDeep(rec, agent)) ? decorate(rec, raw) : raw;
        }
        if (!isManagedScope(agent))
            return raw;
        if (toolStep !== undefined && toolStep !== null) {
            let cached = rec.steps.get(toolStep);
            if (cached === undefined) {
                listBindings(rec, scope, toolStep);
                cached = rec.steps.get(toolStep);
            }
            if (cached === undefined || !cached.names.has(name))
                return undefined;
            return rec.deepMode === true ? decorate(rec, raw) : raw;
        }
        if (!admit(name, agent))
            return undefined;
        return isDeep(rec, agent) ? decorate(rec, raw) : raw;
    }
    function discover(scope) {
        const root = findRoot(scope);
        if (!isPtcRoot(root) && !isHybridRoot(root))
            return undefined;
        return ensure(root) === undefined ? undefined : root;
    }
    function rawSyntax(scope) {
        const root = discover(scope);
        if (root === undefined)
            return [];
        const rec = roots.get(root);
        if (rec === undefined)
            return [];
        try {
            return rec.rawBindings.call(root, scope, undefined);
        }
        catch (error) {
            warn(`capability-policy: cannot index PTC bindings: ${String(error)}`);
            return [];
        }
    }
    function rawDefinition(scope, name) {
        const root = discover(scope);
        if (root === undefined)
            return undefined;
        const rec = roots.get(root);
        if (rec === undefined)
            return undefined;
        try {
            const definition = rec.rawBinding.call(root, name, scope, undefined);
            return definition === undefined ? undefined : { root, definition };
        }
        catch (error) {
            warn(`capability-policy: cannot inspect PTC binding ${name}: ${String(error)}`);
            return undefined;
        }
    }
    function restore() {
        for (const rec of roots.values()) {
            const { root } = rec;
            if (root.bindings === rec.wrappedBindings) {
                if (rec.ownBindings !== undefined)
                    Object.defineProperty(root, 'bindings', rec.ownBindings);
                else
                    Reflect.deleteProperty(root, 'bindings');
            }
            if (rec.wrappedBinding !== undefined && root.binding === rec.wrappedBinding) {
                if (rec.ownBinding !== undefined)
                    Object.defineProperty(root, 'binding', rec.ownBinding);
                else
                    Reflect.deleteProperty(root, 'binding');
            }
        }
        roots.clear();
    }
    return { discover, rawSyntax, rawDefinition, restore };
}
//# sourceMappingURL=ptc-admission.js.map