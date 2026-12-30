import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'

export type PolicyContext = Agent | string | undefined
export function presetOf(ctx: Context, context: PolicyContext): string | undefined {
  if (typeof context === 'string') return context || undefined
  if (!context) return
  const presets = ctx.get('agentPresets') as { presetForSession?: (session: Agent['session']) => string | null } | undefined
  // The registry reads committed selections; a cleared selection must not
  // fall back to the session's original header.
  if (presets?.presetForSession) return presets.presetForSession(context.session) ?? undefined
  return context.session?.header.agentPreset
}
