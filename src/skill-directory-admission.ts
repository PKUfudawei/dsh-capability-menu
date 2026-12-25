/** Project Deep PTC discovery before its own ranking and pagination. */
import { AsyncLocalStorage } from 'node:async_hooks'
import { symbols, type Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'

type Skills = Context['skills']
type Admission = (name: string, agent: Agent) => boolean
interface Projection { target: Skills; agent: Agent; active: boolean }
interface Installation { policies: Set<Admission>; restore: () => void }
const projections = new AsyncLocalStorage<Projection | undefined>()
const installations = new WeakMap<Skills, Installation>()

/** Keep ordinary discovery/loading intact, including concurrent meta_search calls. */
export function installSkillDirectoryAdmission(ctx: Context, resident: Admission): void {
  const service = ctx.skills
  const target = (service as Skills & { [symbols.original]?: Skills })[symbols.original] ?? service
  let state = installations.get(target)
  if (!state) {
    const read = target.list
    const previous = Object.getOwnPropertyDescriptor(target, 'list')
    const policies = new Set<Admission>()
    const wrapped: Skills['list'] = async function (this: Skills, options) {
      const projection = projections.getStore()
      const rows = await read.call(this, options)
      if (!projection?.active || projection.target !== target || options?.scope !== projection.agent) return rows
      const admit = [...policies].at(-1)
      return admit ? rows.filter(row => admit(row.name, projection.agent)) : rows
    }
    target.list = wrapped
    state = { policies, restore: () => {
      if (target.list !== wrapped) return
      if (previous) Object.defineProperty(target, 'list', previous)
      else Reflect.deleteProperty(target, 'list')
    } }
    installations.set(target, state)
  }
  const policy: Admission = (name, agent) => {
    try { return resident(name, agent) } catch (error) {
      ctx.logger.warn(`capability-policy: omitting skill ${name} after directory admission failure: ${String(error)}`)
      return false
    }
  }
  state.policies.add(policy)
  ctx.on('tools/execute', async (exec, next) => {
    const args = exec.arguments as { action?: unknown } | null
    const projection: Projection | undefined = exec.name === 'deep_ptc_tools'
      && args?.action === 'skills' && exec.agent !== undefined
      ? { target, agent: exec.agent, active: true } : undefined
    // Nested unrelated tools must not inherit the directory's restricted view.
    return projections.run(projection, async () => {
      try { return await next() } finally {
        // Detached async work must not retain admission beyond this invocation.
        if (projection) projection.active = false
      }
    })
  })
  ctx.effect(() => () => {
    if (!state.policies.delete(policy) || state.policies.size) return
    state.restore()
    installations.delete(target)
  }, 'capability-menu-policy: restore skill directory admission')
}
