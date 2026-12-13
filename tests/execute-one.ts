import type { Context } from '@deepseek-ai/cordis'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { ToolStep } from '@deepseek-ai/dsh-tools/pipeline'
import type { ToolStep as ToolStepType } from '@deepseek-ai/dsh-tools'

/** Exercise one tool through the host's 0.3.0-rc.1 batch executor. */
export async function executeOne(ctx: Context, input: {
  callId: ToolCallId
  name: string
  arguments: unknown
  signal: AbortSignal
  agent?: Agent
  /**
   * The model step that admits the call. Omittable: 0.3.0-rc.1 executes the
   * root's current entry when no step is passed, which is exactly how
   * `meta_invoke` forwards an On-demand target the step never declared.
   */
  toolStep?: ToolStepType
}) {
  const batch = await ctx.tools.execute({
    calls: [{ type: 'tool-call', id: input.callId, name: input.name, arguments: JSON.stringify(input.arguments) }],
    signal: input.signal,
    ...input.agent === undefined ? {} : { agent: input.agent },
    ...input.toolStep === undefined ? {} : { toolStep: input.toolStep },
  })
  const result = batch.results[0]?.result
  if (result === undefined) throw new Error(`No result for ${input.name}`)
  return result
}

/**
 * Assemble through the 0.3.0-rc.1 host path used before each model step.
 *
 * The host no longer resolves a disposable tool set for assembly. It captures a
 * `ToolStep` from the registry — the step's declarations are what
 * `system-prompt/assemble` projects, and the same step later admits the calls —
 * so capturing one here mirrors `dsh-agent-loop` exactly.
 */
export async function assembleForStep(ctx: Context, agent: Agent = { id: 'test-agent' } as Agent) {
  const toolStep = ToolStep.capture(ctx.tools, agent)
  return await ctx.systemPrompt.assemble({ agent, scope: agent, toolStep })
}
