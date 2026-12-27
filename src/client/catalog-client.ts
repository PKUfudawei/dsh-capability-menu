/**
 * Types + small helpers for the 能力菜单 (Capability Menu) settings
 * section. The component reads/writes the Host `ctx.capabilityPolicy` through
 * the generated `remote.capabilityPolicy` face (see `./remote.ts`), mirroring
 * how `dsh-client-ui-settings-plugin-inventory` consumes
 * `ctx.remote.pluginInventory`.
 */

// The row/detail/payload shapes live in `./remote.ts`: that is where the Typert
// wire schemas are declared, so re-exporting keeps the UI types and the
// validated wire types from drifting apart.
export type {
  SelfUpdateStatus,
  CapabilityRow,
  CatalogDocs,
  SkillFileEntry,
  ToolDetail,
  McpLocation,
  McpInput,
  McpUpdateInput,
  SkillLocation,
  SkillUpdateStatus,
  CapabilityDiagnostics,
  SearchMetadata,
  SearchMetadataUpdate,
} from './remote.ts'
import type { CapabilityRow, CapabilityPolicyMethods, CapabilityDiagnostics } from './remote.ts'

/** Snapshot of the management surface. */
export interface CapabilitySnapshot {
  readonly rows: readonly CapabilityRow[]
  /** Retained for API compatibility; catalog reads do not populate diagnostics. */
  readonly diagnostics?: CapabilityDiagnostics
}

/** The Host `capabilityPolicy` remote face (generated contribution). */
export interface CapabilityPolicyRemote
  extends Omit<CapabilityPolicyMethods, 'setPolicyChoices' | 'getDiagnostics' | 'previewSkillSync' | 'syncSkills'>,
    Partial<Pick<CapabilityPolicyMethods, 'setPolicyChoices' | 'getDiagnostics' | 'previewSkillSync' | 'syncSkills'>> {}

/** Unwrap a RemoteResult-like, throwing a readable error on failure. */
export function unwrap<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string; message: string } },
  what: string,
): T {
  if (!result.ok) throw new Error(`${what} failed: ${result.error.code}: ${result.error.message}`)
  return result.value
}

/**
 * Unwrap a RemoteResult-like for a user-facing mutation.
 *
 * The policy service's messages are already written for the person at the
 * dialog (Chinese, naming the offending path), so the RPC name and error code
 * that `unwrap` adds for diagnostics are dropped here: they would surface as
 * `capabilityPolicy.addSkillLocation failed: <code>: 目录中没有 SKILL.md：…`
 * in a dialog that is otherwise plain Chinese.
 */
export function unwrapMessage<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string; message: string } },
): T {
  if (!result.ok) throw new Error(result.error.message)
  return result.value
}

const EMPTY_SNAPSHOT_RETRY_DELAYS = [250, 500, 1_000, 1_500] as const

/**
 * Grace period for reloads caused by editing the MCP patch.
 *
 * Editing the MCP patch makes dsh hot-reload this plugin, and for the few
 * seconds that takes the whole `capabilityPolicy/*` surface answers
 * `gateway/service-unavailable`. The sum (9.5s) is longer than an observed
 * reload (~8s).
 */
const TRANSIENT_CALL_RETRY_DELAYS = [500, 1_000, 2_000, 3_000, 3_000] as const

/** Host failures that can clear once the reload lands. A 404 is permanent. */
function isTransientHostFailure(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error)
  return (
    /gateway\/(?:service-unavailable|context-(?:unavailable|failed))\b/.test(text) ||
    /transport failure[^\n]*HTTP (?:502|503|504)\b/.test(text)
  )
}

/**
 * Run one host call, retrying failures that can clear after a plugin reload.
 *
 * Anything else — a rejected write, a malformed argument — surfaces on the first
 * attempt: retrying those would only delay the error the operator needs to see.
 */
export async function withTransientRetry<T>(
  work: () => Promise<T>,
  retryDelays: readonly number[] = TRANSIENT_CALL_RETRY_DELAYS,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await work()
    } catch (error) {
      const delayMs = retryDelays[attempt]
      if (delayMs === undefined || !isTransientHostFailure(error)) throw error
      await new Promise<void>(resolve => setTimeout(resolve, delayMs))
    }
  }
}

/** Read one authoritative classification list for the caller’s mode. */
export async function readSnapshot(remote: CapabilityPolicyRemote): Promise<CapabilitySnapshot> {
  const rows = unwrap(await remote.classifyAll(), 'capabilityPolicy.classifyAll')
  return { rows }
}

/**
 * Load the classification list, retrying an empty result briefly because
 * built-in tools can register just after the settings section mounts.
 * Non-empty results remain authoritative and return immediately.
 */
export async function loadSnapshot(
  remote: CapabilityPolicyRemote,
  retryDelays: readonly number[] = EMPTY_SNAPSHOT_RETRY_DELAYS,
): Promise<CapabilitySnapshot> {
  let snapshot = await withTransientRetry(() => readSnapshot(remote))
  for (const delayMs of retryDelays) {
    if (snapshot.rows.length > 0) break
    await new Promise<void>(resolve => setTimeout(resolve, delayMs))
    snapshot = await withTransientRetry(() => readSnapshot(remote))
  }
  return snapshot
}

/** Wait briefly for an MCP's tools to enter the host catalog after registration. */
export async function waitForMcpTools(
  remote: CapabilityPolicyRemote,
  serverName: string,
  retryDelays: readonly number[],
): Promise<CapabilitySnapshot | undefined> {
  const prefix = `mcp__${serverName}__`
  const hasServerTools = (snapshot: CapabilitySnapshot): boolean =>
    snapshot.rows.some(row => row.kind === 'tool' && row.id.startsWith(prefix))

  let snapshot = await withTransientRetry(() => readSnapshot(remote))
  if (hasServerTools(snapshot)) return snapshot
  for (const delayMs of retryDelays) {
    await new Promise<void>(resolve => setTimeout(resolve, delayMs))
    snapshot = await withTransientRetry(() => readSnapshot(remote))
    if (hasServerTools(snapshot)) return snapshot
  }
  return undefined
}
