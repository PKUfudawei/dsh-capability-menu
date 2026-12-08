import type { PromptPresentation } from '@deepseek-ai/dsh-system-prompt'
import { serverNameOf } from './registry.ts'

/**
 * DSH's MCP client publishes literal instructions as `mcp:<server>` sections,
 * independently of tool schemas (verified against dsh-mcp-client 0.2.2-rc.1).
 * Use the caller's registered tool view BEFORE Resident-only admission: an
 * On-demand tool still needs its server's instructions. Empty/unknown servers
 * are not evidence of an explicit Disabled decision.
 */
export function projectMcpInstructions<T extends PromptPresentation>(
  assembly: T,
  tools: readonly { readonly name: string }[],
  isDisabled: (name: string) => boolean,
): T {
  if (!assembly.sections.some(section => section.name.startsWith('mcp:'))) return assembly

  // Shared resource tools are registered even for servers without resources.
  // Their presence must not override an explicit Disabled decision for every
  // tool of a server. Resource-only/unknown servers have no entry below, so
  // their instructions and the host's shared resource guidance stay intact.
  const disabledServers = new Map<string, boolean>()
  for (const tool of tools) {
    if (!tool.name.startsWith('mcp__')) continue
    const server = serverNameOf(tool.name)
    disabledServers.set(server, (disabledServers.get(server) ?? true) && isDisabled(tool.name))
  }
  const sections = assembly.sections.filter(section =>
    !section.name.startsWith('mcp:') || disabledServers.get(section.name.slice(4)) !== true)
  return sections.length === assembly.sections.length ? assembly : { ...assembly, sections }
}
