import { symbols, type Context } from '@deepseek-ai/cordis'
import type { ToolDefinition, ToolRegistry } from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ScopeKey } from '@deepseek-ai/dsh-scope'

/**
 * A read that bypasses admission and sees every registration.
 *
 * The catalog, search, policy and remote layers must enumerate Resident,
 * On-demand and Disabled capabilities alike; only the model-facing projection
 * is filtered. `ctx.tools[Symbol.for('original')]` is the Cordis proxy target
 * holding the installed wrapper, so the accessor below walks from there.
 */
const unfilteredGetAll = new WeakMap<object, (scope?: ScopeKey) => readonly ToolDefinition[]>()

type ToolsWithSymbols = ToolRegistry & { [symbols.original]?: ToolRegistry }

/**
 * Resolve the object that actually owns `getAll` — the proxy target rather
 * than the Cordis service proxy in front of it.
 */
function backingTools(tools: ToolRegistry): ToolRegistry {
  return (tools as ToolsWithSymbols)[symbols.original] ?? tools
}

/**
 * Find the class-level `getAll` behind a Cordis service.
 *
 * Cordis installs service methods as own properties on both the proxy and its
 * target, so any wrapper this plugin assigns shadows the original there. The
 * prototype keeps the untouched method, which is what an unfiltered read needs.
 *
 * @param tools - the service proxy or its target.
 * @returns the prototype method, or undefined when none is reachable.
 */
function findPrototypeGetAll(tools: ToolRegistry): ToolRegistry['getAll'] | undefined {
  let cursor: object | null = tools
  while (cursor !== null) {
    const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(cursor) as object, 'getAll')
    const candidate = descriptor?.value as ToolRegistry['getAll'] | undefined
    if (typeof candidate === 'function') return candidate
    cursor = Object.getPrototypeOf(cursor) as object | null
  }
  return undefined
}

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
export function getUnfilteredToolSchemas(tools: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[] {
  // Key on the proxy target: Cordis hands out a *new* service proxy on every
  // `ctx.tools` read, so the proxy itself is useless as a WeakMap identity.
  const original = unfilteredGetAll.get(backingTools(tools) as object)
  return original === undefined ? tools.getAll(scope) : original(scope)
}


/**
 * Whether a scope is an Agent, which is what admission filters on.
 *
 * An Agent always carries `id` + `session`; a preset scope is a bare string and
 * the unscoped view is `undefined`. Testing `session` alone rejected Agent
 * stubs without a Session (older tests build `{ id } as Agent`), which silently
 * turned admission off for them and let On-demand tools back into the prompt.
 */
function isAgentScope(scope: ScopeKey | undefined): scope is Agent {
  return scope !== undefined && typeof scope === 'object' && 'id' in scope
}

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
export function installToolAdmission(
  ctx: Context,
  isAdmitted: (name: string, agent: Agent | undefined) => boolean,
): boolean {
  // `ctx.tools` is a Cordis service proxy: assigning `proxy.getAll = …` writes
  // through to the ToolsService instance, which is what `ToolStep.capture`
  // calls, so there is no separate backing object to patch.
  const tools = ctx.tools
  // If this plugin mounts twice (a reload, or a policy remount), the live
  // `getAll` is the earlier wrapper. Unwrapping to the recorded original keeps
  // nesting from compounding — otherwise the second wrapper filters an already
  // filtered list and `getUnfilteredToolSchemas` would hand back the filtered
  // set, silently emptying the catalog for `meta_search`.
  const key = backingTools(tools) as object
  const recorded = unfilteredGetAll.get(key)
  // Cordis copies each service method onto both the proxy and its target, so
  // neither `ctx.tools.getAll` nor `ctx.tools[symbols.original].getAll` stays
  // the class method after the first assignment. The prototype entry is the
  // only stable unfiltered reader, so capture it once and delegate to it.
  const live = findPrototypeGetAll(tools) ?? tools.getAll
  if (typeof live !== 'function') return false
  // `live` is the prototype method, so it needs an explicit receiver: the
  // proxy target holds the service state the method reads.
  const receiver = backingTools(tools)
  // Calling the recorded reader keeps `getUnfilteredToolSchemas` honest across
  // remounts; `live` is what this wrapper itself must delegate to.
  const readAll = recorded ?? ((scope?: ScopeKey) => live.call(receiver, scope))
  let active = true

  const wrapped = function (this: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[] {
    const all = live.call(this, scope)
    if (!active || !isAgentScope(scope)) return all
    try {
      return all.filter(tool => isAdmitted(tool.name, scope))
    } catch (error) {
      // A broken classifier must not empty the model's tool list.
      ctx.logger.warn(`capability-policy: tool admission failed; retaining host selection: ${String(error)}`)
      return all
    }
  }

  // Record before assigning so `getUnfilteredToolSchemas` resolves even while
  // another listener is running between the two statements.
  unfilteredGetAll.set(key, readAll)
  tools.getAll = wrapped
  ctx.effect(() => () => {
    active = false
    if (tools.getAll === wrapped) tools.getAll = live
    unfilteredGetAll.delete(key)
  }, 'capability-menu-policy: restore tool admission')
  return true
}
