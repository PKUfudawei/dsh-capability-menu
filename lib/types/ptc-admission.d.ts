import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ScopeKey } from '@deepseek-ai/dsh-scope';
/** Minimum surface a PTC program root exposes to admission. */
export interface PtcRoot {
    bindings: (scope?: ScopeKey, toolStep?: unknown) => readonly ToolDefinition[];
    binding?: (name: string, scope?: ScopeKey, toolStep?: unknown) => ToolDefinition | undefined;
    renderSdk?: (toolStep: unknown) => string;
    pipeline?: unknown;
    [key: string]: unknown;
}
/** Match capability-menu's existing definition of a scoped caller. */
export declare function isManagedScope(scope: unknown): scope is ScopeKey;
/** Structural check for the program registry used by the `ptc` root. */
export declare function isPtcRoot(root: unknown): root is PtcRoot;
/**
 * A preset may mount its own PTC registry inside a closure and select a plain
 * facade as root (dsh-flash-presets does this). Such a facade exposes
 * `bindings()` but not `binding()` / `renderSdk()`; its SDK text is rendered
 * from the closure, so admission has to filter `tools:sdk` separately.
 */
export declare function isHybridRoot(root: unknown): root is PtcRoot;
/**
 * Authorize a direct one-call forward from meta_invoke while it runs through
 * the PTC registry's own pipeline. The bypass is scoped to this root and this
 * async execution only; model-authored programs still use the filtered view.
 */
export declare function runWithPtcForward<T>(root: PtcRoot, fn: () => T): T;
/**
 * @param target backing ToolsService (the unproxied Cordis service)
 * @param getAdmit current policy
 * @param warn logger adapter
 */
export declare function createPtcAdmission(target: unknown, getAdmit: (name: string, agent: Agent) => boolean, warn: (message: string) => void): {
    discover: (scope?: ScopeKey) => PtcRoot | undefined;
    rawSyntax: (scope?: ScopeKey) => readonly ToolDefinition[];
    rawDefinition: (scope: ScopeKey | undefined, name: string) => {
        root: PtcRoot;
        definition: ToolDefinition;
    } | undefined;
    restore: () => void;
};
//# sourceMappingURL=ptc-admission.d.ts.map