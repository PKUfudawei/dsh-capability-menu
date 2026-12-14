import { symbols, type Context } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ScopeKey } from '@deepseek-ai/dsh-scope'

type Admission = (name: string, agent: Agent) => boolean
type ToolRegistry = Pick<Context['tools'], 'getAll'>
type Reader = ToolRegistry['getAll']

// Cordis returns a new proxy for each service read. Keep one wrapper per
// backing service; the most recent live policy controls declarations.
const installations = new WeakMap<ToolRegistry, { read: Reader; policies: Set<Admission>; restore: () => void }>()

function backingTools(tools: ToolRegistry): ToolRegistry {
  return (tools as ToolRegistry & { [symbols.original]?: ToolRegistry })[symbols.original] ?? tools
}

export function getUnfilteredToolSchemas(tools: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[] {
  const target = backingTools(tools)
  const state = installations.get(target)
  return state ? state.read.call(target, scope) : tools.getAll(scope)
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
      if (!scope || typeof scope !== 'object' || !('id' in scope)) return all
      const admit = [...policies].at(-1)
      return admit ? all.filter(tool => admit(tool.name, scope as Agent)) : all
    }
    target.getAll = wrapped
    const restore = () => {
      if (target.getAll !== wrapped) return
      if (previous) Object.defineProperty(target, 'getAll', previous)
      else Reflect.deleteProperty(target, 'getAll')
    }
    state = { read, policies, restore }
    installations.set(target, state)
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
    state.restore()
    installations.delete(target)
  }, 'capability-menu-policy: restore tool admission')
  return true
}
