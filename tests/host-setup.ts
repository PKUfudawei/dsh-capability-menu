import { Context } from '@deepseek-ai/cordis'
import { SessionDataService } from '@deepseek-ai/dsh-session-data'
import SessionProjection from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'

/** Mount rc.2 services in dependency order: data → projections → prompt → tools. */
export async function mountHostServices(ctx: Context): Promise<Context> {
  await ctx.plugin(SessionDataService)
  await ctx.plugin(SessionProjection)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  return ctx
}

/** Capture the same ToolStep that the host uses for prompt declarations and calls. */
export async function assembleForAgent(ctx: Context, agent: Agent) {
  const { ToolStep } = await import('@deepseek-ai/dsh-tools/pipeline')
  const toolStep = ToolStep.capture(ctx.tools, agent)
  return {
    toolStep,
    assembly: await ctx.systemPrompt.assemble({ scope: agent, toolStep }),
  }
}
