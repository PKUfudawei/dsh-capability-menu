import { type Context } from '@deepseek-ai/cordis';
import type { ToolDefinition, ToolRegistry } from '@deepseek-ai/dsh-tools';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ScopeKey } from '@deepseek-ai/dsh-scope';
/**
 * List every registered tool for a scope, ignoring Resident/On-demand/Disabled
 * admission.
 *
 * DSH 0.3.0-rc.1 removed `ctx.tools.schemas()`, so a caller that needs the
 * unfiltered schema list has to go through `getAll()`. That method is wrapped by
 * {@link installToolAdmission}, which makes this accessor the only honest way
 * to ask for the full picture: it reaches the unwrapped `getAll` recorded when
 * admission was installed, and falls back to the live `getAll` when this plugin
 * never installed (or has since torn down) the wrapper.
 *
 * @param tools - the host tool service.
 * @param scope - the Agent, preset, or unscoped view to read.
 * @returns every registration the scope can see, in registration order.
 */
export declare function getUnfilteredToolSchemas(tools: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[];
/**
 * Hide non-Resident tools from the tool list a model step declares.
 *
 * DSH 0.3.0-rc.1 dropped the `tools.resolve()` projection hook that earlier
 * releases offered. Declarations now come from `ToolStep.capture()`, which
 * merely calls `tools.getAll(agent)` and freezes the result into the step. So
 * `getAll` is the one seam that both the prompt's tool list and the step's
 * declared set read: filtering it hides On-demand tools from the model without
 * unregistering them.
 *
 * Two deliberate limits on the filter:
 *
 * - It applies only to a live Agent scope. The registry, search, remote and
 *   policy layers enumerate the catalog through {@link getUnfilteredToolSchemas},
 *   and an untagged scope (a preset, or the unscoped view) keeps the full list
 *   so those reads stay complete.
 * - It leaves dispatch alone. `ctx.tools.execute()` resolves the root's entry
 *   directly and only consults the step when one is passed, so an On-demand
 *   target stays reachable for `meta_invoke`'s nested call while the model
 *   itself cannot name it.
 *
 * @param ctx - the policy plugin context owning the wrapper's lifetime.
 * @param isAdmitted - whether a tool may appear in a model step's declaration
 *   list for a given Agent. The policy passes Resident-or-meta here, which
 *   excludes On-demand *and* Disabled tools — a Disabled tool must vanish from
 *   the declarations even when it is also named resident.
 * @returns whether admission was installed; false when the host has no
 *   `getAll` to wrap, which leaves the step's declarations untouched.
 */
export declare function installToolAdmission(ctx: Context, isAdmitted: (name: string, agent: Agent | undefined) => boolean): boolean;
//# sourceMappingURL=tool-admission.d.ts.map