import { Context } from '@deepseek-ai/cordis'
import { SessionDataService } from '@deepseek-ai/dsh-session-data'
import SessionProjection from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'

/**
 * Mount the host services a tool-hosting Context needs in DSH 0.3.0-rc.1.
 *
 * Two new links appeared since 0.2.2 and both are load-bearing here:
 *
 * - `SystemPrompt` now injects `sessionProjections`, and `ToolsService` now
 *   injects `systemPrompt`. A Cordis fiber whose injection is unsatisfied
 *   stays pending forever, so mounting `ToolRuntime` first — as every test
 *   used to do — silently leaves `ctx.tools` undefined instead of failing
 *   loudly.
 * - `sessionProjections` itself injects `sessionData`, which only the
 *   `SessionDataService` class provides (the package has no default export).
 *
 * Mount order therefore has to be data → projections → prompt → tools.
 *
 * @param ctx - the Context to populate, already constructed but empty.
 * @returns the same Context, for chaining.
 */
export async function mountHostServices(ctx: Context): Promise<Context> {
  await ctx.plugin(SessionDataService)
  await ctx.plugin(SessionProjection)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  return ctx
}

/**
 * Capture the tool step a model step would see for one Agent.
 *
 * 0.3.0-rc.1 replaced the assembly-time `tools.resolve()` with a
 * `ToolStep.capture()` taken by `dsh-agent-loop` before every model step; the
 * step is what both the prompt's tool list and the call admission read.
 */
export async function assembleForAgent(ctx: Context, agent: Agent) {
  const { ToolStep } = await import('@deepseek-ai/dsh-tools/pipeline')
  const toolStep = ToolStep.capture(ctx.tools, agent)
  return {
    toolStep,
    assembly: await ctx.systemPrompt.assemble({ scope: agent, toolStep }),
  }
}
