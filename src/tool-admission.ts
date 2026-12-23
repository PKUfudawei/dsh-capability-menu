import { symbols, type Context } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ScopeKey } from '@deepseek-ai/dsh-scope'
import { createPtcAdmission, isManagedScope, type PtcRoot } from './ptc-admission.ts'

type Admission = (name: string, agent: Agent) => boolean
type ToolRegistry = Pick<Context['tools'], 'getAll'>
type Reader = ToolRegistry['getAll']

interface AdmissionState {
  read: Reader
  policies: Set<Admission>
  restore: () => void
  ptc: ReturnType<typeof createPtcAdmission>
}

// Cordis returns a new proxy for each service read. Keep one wrapper per
// backing service; the most recent live policy controls declarations.
const installations = new WeakMap<ToolRegistry, AdmissionState>()

function backingTools(tools: ToolRegistry): ToolRegistry {
  return (tools as ToolRegistry & { [symbols.original]?: ToolRegistry })[symbols.original] ?? tools
}

export function getUnfilteredToolSchemas(tools: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[] {
  const target = backingTools(tools)
  const state = installations.get(target)
  const native = state ? state.read.call(target, scope) : tools.getAll(scope)
  if (!state) return native
  // PTC roots expose only run_code through tools.getAll/get. Their program
  // bindings are the real tool catalog, so append them without duplicates.
  const bindings = state.ptc.rawSyntax(scope)
  if (bindings.length === 0) return native
  const seen = new Set(native.map(tool => tool.name))
  const extra = bindings.filter(tool => tool && typeof tool.name === 'string' && !seen.has(tool.name))
  return extra.length === 0 ? native : [...native, ...extra]
}

/** Resolve a PTC program binding that tools.get(name, agent) cannot see. */
export function getPtcToolBinding(
  tools: ToolRegistry,
  scope: unknown,
  name: string,
): { root: PtcRoot; definition: ToolDefinition } | undefined {
  const state = installations.get(backingTools(tools))
  return state ? state.ptc.rawDefinition(scope as ScopeKey | undefined, name) : undefined
}

export function installToolAdmission(ctx: Context, isAdmitted: Admission): boolean {
  const target = backingTools(ctx.tools)
  let state = installations.get(target)
  if (!state) {
    const read = target.getAll
    if (typeof read !== 'function') return false
    const previous = Object.getOwnPropertyDescriptor(target, 'getAll')
    const policies = new Set<Admission>()
    const wrapped: Reader = function (this: ToolRegistry, scope?: ScopeKey) {
      const all = read.call(this, scope)
      if (!isManagedScope(scope)) return all
      const admit = [...policies].at(-1)
      // run_code is the sole model entry into PTC and is never a managed
      // capability; never let a policy make the whole program unreachable.
      return admit ? all.filter(tool => tool.name === 'run_code' || admit(tool.name, scope as Agent)) : all
    }
    target.getAll = wrapped
    const restore = () => {
      if (target.getAll !== wrapped) return
      if (previous) Object.defineProperty(target, 'getAll', previous)
      else Reflect.deleteProperty(target, 'getAll')
    }
    state = {
      read,
      policies,
      restore,
      ptc: createPtcAdmission(
        target,
        (name, agent) => {
          const admit = [...policies].at(-1)
          return admit ? admit(name, agent) : true
        },
        message => ctx.logger.warn(message),
      ),
    }
    installations.set(target, state)
    state.ptc.discover(undefined)
  }
  const policy: Admission = (name, agent) => {
    try {
      return isAdmitted(name, agent)
    } catch (error) {
      ctx.logger.warn(`capability-policy: omitting ${name} after admission failure: ${String(error)}`)
      return false
    }
  }
  state.policies.add(policy)
  ctx.effect(() => () => {
    if (!state.policies.delete(policy) || state.policies.size) return
    state.ptc.restore()
    state.restore()
    installations.delete(target)
  }, 'capability-menu-policy: restore tool admission')
  return true
}
