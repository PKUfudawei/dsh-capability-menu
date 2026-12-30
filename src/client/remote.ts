/**
 * Client-side Typert remote contribution for the `capabilityPolicy` Host
 * gateway (`src/server/remote.ts`). Mirrors the generated shape that
 * `@deepseek-ai/dsh-typert-generator` emits (see
 * `@deepseek-ai/dsh-host-plugin-inventory/lib/typert.remote-client.js`): it
 * augments `@deepseek-ai/dsh-typert-protocol` with the `capabilityPolicy`
 * namespace and exports a `TYPERT_REMOTE` contribution that the browser
 * plugin mounts via `ctx.remote.$mount(...)`.
 */
import { z } from 'zod'
import type { PolicyEdit, SkillSyncPreview } from '../policy-types.ts'
import type { PolicyChoiceMaps } from '../policy-snapshot.ts'
import type { SearchSettingsData } from '../search-settings-snapshot.ts'
import { CAPABILITY_RPC_METHODS, type CapabilityRpcMethod } from '../capability-rpc.ts'
import type { RemoteResult, TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type { CapabilityDiagnostics } from '../registry.ts'
export type { CapabilityDiagnostics } from '../registry.ts'
export type { SearchMetadata, SearchMetadataUpdate } from '../registry.ts'
import type { SearchMetadata, SearchMetadataUpdate } from '../registry.ts'

/** Create a strict codec for the current Typert protocol. */
function strictCodec(typeSymbol: string, schema: { parse(value: unknown): unknown }) {
  return { mode: 'strict' as const, typeSymbol, create: () => schema }
}

/** Explicit tier edit within one mode. */
export type PolicyChoice = PolicyEdit
export interface CapabilityRow {
  readonly policySource?: string
  readonly id: string
  readonly kind: 'tool' | 'skill'
  readonly name: string
  readonly server?: string
  /** Skill source root label (`project-dsh`/`user-agents`/…), present only for skills. */
  readonly source?: string
  /**
   * Agent preset id, present only for skills that live in a preset's own layer.
   * The source label is `custom` for these as well, so this is what tells a
   * preset skill apart from one in a user-configured `customSkillDirs` root.
   */
  readonly preset?: string
  /** The skill's own directory on disk, present only for skills whose provider has one. */
  readonly path?: string
  readonly class: 'resident' | 'on-demand' | 'disabled'
  readonly classLabel?: string
  readonly mandatory: boolean
}

/** Current exposure rules and the live on-demand search summaries. */
export interface CatalogDocs {
  /** Effective rule configuration in YAML. */
  readonly policyYaml: string
  readonly summaryMaxChars: number
  readonly searchSettingsEnabled: boolean
  readonly onDemand: readonly {
    readonly id: string
    readonly kind: 'tool' | 'skill'
    readonly summary: string
    readonly server?: string
  }[]
}

export interface SelfUpdateStatus {
  readonly current: string
  readonly latest: string
  readonly updateAvailable: boolean
  readonly updatable: boolean
  readonly reason?: 'local' | 'non-registry' | 'profile-unavailable'
  readonly sourcePath?: string
}

const selfUpdateStatus$schema = z.object({
  current: z.string(),
  latest: z.string(),
  updateAvailable: z.boolean(),
  updatable: z.boolean(),
  reason: z.union([z.literal('local'), z.literal('non-registry'), z.literal('profile-unavailable')]).optional(),
  sourcePath: z.string().optional(),
})

const capabilityDiagnostics$schema = z.object({
  unavailableSkills: z.array(z.object({ name: z.string(), source: z.string(), preset: z.string().optional() })),
  shadowedSkills: z.array(z.object({ name: z.string(), selectedFrom: z.string(), shadowedFrom: z.string() })),
  brokenPresets: z.array(z.object({ id: z.string(), reason: z.string() })),
  unbrowseableSkills: z.array(z.object({ name: z.string(), reason: z.string() })),
  undocumentedSkills: z.array(z.object({ name: z.string(), summary: z.string() })),
  catalog: z.object({
    state: z.union([z.literal('empty'), z.literal('ready')]),
    count: z.number(),
  }),
})

/** One direct child in a skill directory listing. */
export interface SkillFileEntry {
  readonly name: string
  readonly type: 'file' | 'directory'
}

/** Full detail projection of one capability (schema, description, stats). */
export interface ToolDetail {
  readonly id: string
  readonly kind: 'tool' | 'skill'
  readonly actions: readonly string[]
  readonly name: string
  readonly description: string
  readonly whenToUse?: string
  readonly skillContent?: string
  readonly parameters: Record<string, unknown>
  readonly output?: Record<string, unknown>
  readonly origin: {
    readonly provider: string
    readonly serverName?: string
    readonly path?: string
    readonly source?: string
    readonly preset?: string
  }
  readonly tags: readonly string[]
  readonly stats: {
    readonly uses: number
    readonly successes: number
    readonly failures: number
    readonly totalMs: number
    readonly lastUsedAt?: number
  }
}

/** One MCP server declared in the patch file. */
export interface McpLocation {
  readonly id: string
  readonly serverName: string
  readonly transport: 'stdio' | 'streamable-http'
  readonly disabled: boolean
  readonly command?: string
  readonly args?: readonly string[]
  readonly env?: Readonly<Record<string, string>>
  readonly cwd?: string
  readonly url?: string
  readonly headers?: Readonly<Record<string, string>>
  readonly toolCallTimeoutMs?: number
}

/** One skill entry under a managed skill root (the user root or a project's). */
export interface SkillLocation {
  /** The entry's own name under `entryDir`; what update and remove address. */
  readonly name: string
  /** The name the skill declares in its `SKILL.md` — dsh's identity for it, and what a capability row is named. */
  readonly skillName?: string
  readonly path: string
  readonly linked: boolean
  readonly valid: boolean
  /** `user` for the default root, `project` for a project's own skill root. */
  readonly root: 'user' | 'project'
  /** The skills directory holding the entry; pass it back to update or remove. */
  readonly entryDir: string
  /** The directory the entry points at, with symlinks resolved. */
  readonly target?: string
}

export interface SkillUpdateStatus {
  readonly status: 'current' | 'available' | 'modified' | 'unmanaged'
  readonly name: string
  readonly entryDir: string
  readonly sourceUrl?: string
  readonly latestCommitUrl?: string
  readonly latestCommitRevision?: string
  readonly latestCommitSubject?: string
  readonly installedRevision?: string
  readonly latestRevision?: string
  readonly changedFiles?: readonly string[]
  readonly compareUrl?: string
  readonly gitManaged?: boolean
}

/** Input for registering a new MCP server. */
export interface McpInput {
  readonly serverName: string
  readonly transport: 'stdio' | 'streamable-http'
  readonly command?: string
  readonly args?: readonly string[]
  readonly env?: Readonly<Record<string, string>>
  readonly cwd?: string
  readonly url?: string
  readonly headers?: Readonly<Record<string, string>>
  readonly toolCallTimeoutMs?: number
}

/** Input for editing a declared server (`serverName` is immutable). */
export type McpUpdateInput = Omit<McpInput, 'serverName'>

const stringRecord$schema = z.record(z.string(), z.string())

const mcpLocation$schema = z.object({
  id: z.string().readonly(),
  serverName: z.string().readonly(),
  transport: z.union([z.literal('stdio'), z.literal('streamable-http')]).readonly(),
  disabled: z.boolean().readonly(),
  command: z.string().optional().readonly(),
  args: z.array(z.string()).optional().readonly(),
  env: stringRecord$schema.optional().readonly(),
  cwd: z.string().optional().readonly(),
  url: z.string().optional().readonly(),
  headers: stringRecord$schema.optional().readonly(),
  toolCallTimeoutMs: z.number().optional().readonly(),
})

const skillLocation$schema = z.object({
  name: z.string().readonly(),
  skillName: z.string().optional().readonly(),
  path: z.string().readonly(),
  linked: z.boolean().readonly(),
  valid: z.boolean().readonly(),
  root: z.union([z.literal('user'), z.literal('project')]).readonly(),
  entryDir: z.string().readonly(),
  target: z.string().optional().readonly(),
})

const skillUpdateStatus$schema = z.object({
  status: z.union([z.literal('current'), z.literal('available'), z.literal('modified'), z.literal('unmanaged')]),
  name: z.string(),
  entryDir: z.string(),
  sourceUrl: z.string().optional(),
  latestCommitUrl: z.string().optional(),
  latestCommitRevision: z.string().optional(),
  latestCommitSubject: z.string().optional(),
  installedRevision: z.string().optional(),
  latestRevision: z.string().optional(),
  changedFiles: z.array(z.string()).optional(),
  compareUrl: z.string().optional(),
  gitManaged: z.boolean().optional(),
})

const mcpInput$schema = z.object({
  serverName: z.string(),
  transport: z.union([z.literal('stdio'), z.literal('streamable-http')]),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  env: stringRecord$schema.optional(),
  cwd: z.string().optional(),
  url: z.string().optional(),
  headers: stringRecord$schema.optional(),
  toolCallTimeoutMs: z.number().optional(),
})

const mcpUpdateInput$schema = z.object({
  transport: z.union([z.literal('stdio'), z.literal('streamable-http')]),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  env: stringRecord$schema.optional(),
  cwd: z.string().optional(),
  url: z.string().optional(),
  headers: stringRecord$schema.optional(),
  toolCallTimeoutMs: z.number().optional(),
})

const capabilityRow$schema = z.object({
  policySource: z.string().optional(),
  id: z.string().readonly(),
  kind: z.union([z.literal('tool'), z.literal('skill')]).readonly(),
  name: z.string().readonly(),
  server: z.string().optional().readonly(),
  source: z.string().optional().readonly(),
  preset: z.string().optional().readonly(),
  path: z.string().optional().readonly(),
  class: z.union([z.literal('resident'), z.literal('on-demand'), z.literal('disabled')]).readonly(),
  classLabel: z.string().optional().readonly(),
  mandatory: z.boolean().readonly(),
})

const skillFileEntry$schema = z.object({
  name: z.string().readonly(),
  type: z.union([z.literal('file'), z.literal('directory')]).readonly(),
})

const catalogDocs$schema = z.object({
  policyYaml: z.string().readonly(),
  summaryMaxChars: z.number().readonly(),
  searchSettingsEnabled: z.boolean().readonly(),
  onDemand: z
    .array(
      z.object({
        id: z.string().readonly(),
        kind: z.union([z.literal('tool'), z.literal('skill')]).readonly(),
        summary: z.string().readonly(),
        server: z.string().optional().readonly(),
      }),
    )
    .readonly(),
})

const toolDetail$schema = z.object({
  id: z.string().readonly(),
  kind: z.union([z.literal('tool'), z.literal('skill')]).readonly(),
  actions: z.array(z.string()).readonly(),
  name: z.string().readonly(),
  description: z.string().readonly(),
  whenToUse: z.string().optional().readonly(),
  skillContent: z.string().optional().readonly(),
  parameters: z.record(z.string(), z.unknown()).readonly(),
  output: z.record(z.string(), z.unknown()).optional().readonly(),
  origin: z
    .object({
      provider: z.string().readonly(),
      serverName: z.string().optional().readonly(),
      path: z.string().optional().readonly(),
      source: z.string().optional().readonly(),
      preset: z.string().optional().readonly(),
    })
    .readonly(),
  tags: z.array(z.string()).readonly(),
  stats: z
    .object({
      uses: z.number().readonly(),
      successes: z.number().readonly(),
      failures: z.number().readonly(),
      totalMs: z.number().readonly(),
      lastUsedAt: z.number().optional().readonly(),
    })
    .readonly(),
})

const searchMetadata$schema = z.object({
  id: z.string(),
  kind: z.union([z.literal('tool'), z.literal('skill')]),
  defaultDescription: z.string(),
  description: z.string().optional(),
  maxChars: z.number(),
})

const searchMetadataUpdate$schema = z.object({
  id: z.string(),
  kind: z.union([z.literal('tool'), z.literal('skill')]),
  description: z.string(),
})

const choiceSchema = z.object({
  kind: z.enum(['tools', 'skills']),
  id: z.string().min(1),
  tier: z.enum(['resident', 'on-demand', 'disabled']),
})
const tierSchema = z.enum(['resident', 'on-demand', 'disabled'])
const policyChoiceMapsSchema = z.object({
  tools: z.record(z.string(), tierSchema),
  skills: z.record(z.string(), tierSchema),
})
const syncPreviewSchema = z.object({
  source: z.string(), revision: z.string(),
  targets: z.array(z.object({
    preset: z.string(), skipped: z.array(z.string()),
    counts: z.object({ resident: z.number(), 'on-demand': z.number(), disabled: z.number() }),
    changes: z.array(z.object({ id: z.string(), before: z.enum(['resident', 'on-demand', 'disabled']), after: z.enum(['resident', 'on-demand', 'disabled']) })),
  })),
})

/** Typed browser calls for the current host gateway. */
export interface CapabilityPolicyMethods {
  previewSkillSync: (source: string, targets: string[]) => Promise<RemoteResult<SkillSyncPreview>>
  syncSkills: (source: string, targets: string[], revision: string) => Promise<RemoteResult<void>>
  checkSelfUpdate: () => Promise<RemoteResult<SelfUpdateStatus>>
  installSelfUpdate: (version: string) => Promise<RemoteResult<void>>
  switchSelfToNpm: (version: string) => Promise<RemoteResult<void>>
  setPolicyChoices: (preset: string, changes: PolicyChoice[]) => Promise<RemoteResult<void>>
  getPolicyChoices: (preset: string) => Promise<RemoteResult<PolicyChoiceMaps>>
  classifyAll: (preset?: string) => Promise<RemoteResult<CapabilityRow[]>>
  getDiagnostics: () => Promise<RemoteResult<CapabilityDiagnostics>>
  refresh: () => Promise<RemoteResult<void>>
  catalogVersion: () => Promise<RemoteResult<number>>
  listSkillDir: (id: string, relPath?: string) => Promise<RemoteResult<SkillFileEntry[] | undefined>>
  readSkillFile: (id: string, relPath: string) => Promise<RemoteResult<string | undefined>>
  getDetail: (id: string, preset?: string) => Promise<RemoteResult<ToolDetail | undefined>>
  getSearchMetadata: (id: string, kind: 'tool' | 'skill') => Promise<RemoteResult<SearchMetadata | undefined>>
  updateSearchMetadata: (input: SearchMetadataUpdate) => Promise<RemoteResult<void>>
  getSearchSettings: () => Promise<RemoteResult<SearchSettingsData>>
  importSearchSettings: (input: SearchSettingsData) => Promise<RemoteResult<void>>
  updateSummaryMaxChars: (value: number) => Promise<RemoteResult<void>>
  getCatalogDocs: (preset?: string) => Promise<RemoteResult<CatalogDocs>>
  listLocations: () => Promise<RemoteResult<McpLocation[]>>
  addLocation: (input: McpInput) => Promise<RemoteResult<string>>
  removeLocation: (id: string) => Promise<RemoteResult<boolean>>
  updateLocation: (id: string, input: McpUpdateInput) => Promise<RemoteResult<boolean>>
  listSkillLocations: () => Promise<RemoteResult<SkillLocation[]>>
  addSkillLocation: (dir: string, projectPath?: string) => Promise<RemoteResult<string>>
  importSkillFromGitHub: (url: string, projectPath?: string) => Promise<RemoteResult<string>>
  removeSkillLocation: (name: string, entryDir?: string) => Promise<RemoteResult<boolean>>
  adoptSkillLocation: (name: string) => Promise<RemoteResult<string>>
  updateSkillLocation: (name: string, dir: string, entryDir?: string) => Promise<RemoteResult<boolean>>
  dissociateGitHubSkillSource: (name: string, entryDir?: string) => Promise<RemoteResult<boolean>>
  checkSkillUpdate: (name: string, entryDir?: string) => Promise<RemoteResult<SkillUpdateStatus>>
  associateGitHubSkillSource: (name: string, url: string, entryDir?: string) => Promise<RemoteResult<SkillUpdateStatus>>
  updateSkillFromGitHub: (name: string, entryDir?: string) => Promise<RemoteResult<{ revision: string }>>
}

type CapabilityPolicyRoutes = {
  [K in keyof CapabilityPolicyMethods as `capabilityPolicy/${K}`]: CapabilityPolicyMethods[K]
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespace$6361706162696c697479506f6c696379 extends CapabilityPolicyMethods {}
  interface TypertRemoteMap extends CapabilityPolicyRoutes {}
}

/** Build wire metadata from the same parameter list the host registers. */
function remoteDescriptor(
  method: CapabilityRpcMethod,
  codecs: Record<string, ReturnType<typeof strictCodec>>,
  result: ReturnType<typeof strictCodec>,
): TypertRemoteContribution['descriptors'][number] {
  const [, required, optional] = CAPABILITY_RPC_METHODS.find(row => row[0] === method)!
  return {
    id: `@daweifu/capability-menu#capabilityPolicy/${method}`,
    service: 'capabilityPolicy',
    namespace: 'capabilityPolicy',
    method,
    invocation: { kind: 'direct' },
    parameters: [...required, ...optional].map(name => {
      const codec = codecs[name]
      if (!codec) throw new Error(`Missing capabilityPolicy codec: ${method}.${name}`)
      return {
        name,
        wire: name,
        source: 'json' as const,
        codec,
        ...((optional as readonly string[]).includes(name) ? { acceptsUndefined: true as const } : {}),
      }
    }),
    result,
  }
}

export const TYPERT_REMOTE: TypertRemoteContribution = {
  package: '@daweifu/capability-menu',
  descriptors: [
    remoteDescriptor('previewSkillSync', { source: strictCodec('source', z.string()), targets: strictCodec('targets', z.array(z.string())) }, strictCodec('SkillSyncPreview', syncPreviewSchema)),
    remoteDescriptor('syncSkills', { source: strictCodec('source', z.string()), targets: strictCodec('targets', z.array(z.string())), revision: strictCodec('revision', z.string()) }, strictCodec('void', z.void())),
    remoteDescriptor(
      'setPolicyChoices',
      {
        preset: strictCodec('preset', z.string()),
        changes: strictCodec('changes', z.array(choiceSchema)),
      },
      strictCodec('setPolicyChoices', z.void()),
    ),
    remoteDescriptor(
      'getPolicyChoices',
      {
        preset: strictCodec('preset', z.string()),
      },
      strictCodec('getPolicyChoices', policyChoiceMapsSchema),
    ),
    remoteDescriptor('checkSelfUpdate', {}, strictCodec('SelfUpdateStatus', selfUpdateStatus$schema)),
    remoteDescriptor(
      'installSelfUpdate',
      {
        version: strictCodec('string', z.string()),
      },
      strictCodec('void', z.undefined()),
    ),
    remoteDescriptor(
      'switchSelfToNpm',
      {
        version: strictCodec('string', z.string()),
      },
      strictCodec('void', z.undefined()),
    ),
    remoteDescriptor(
      'classifyAll',
      {
        preset: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#CapabilityRow', z.array(capabilityRow$schema)),
    ),
    remoteDescriptor(
      'getDiagnostics',
      {},
      strictCodec('@daweifu/capability-menu#CapabilityDiagnostics', capabilityDiagnostics$schema),
    ),
    remoteDescriptor('refresh', {}, strictCodec('void', z.undefined())),
    remoteDescriptor(
      'listSkillDir',
      {
        id: strictCodec('string', z.string()),
        relPath: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#SkillFileEntry[]', z.array(skillFileEntry$schema).optional()),
    ),
    remoteDescriptor(
      'readSkillFile',
      {
        id: strictCodec('string', z.string()),
        relPath: strictCodec('string', z.string()),
      },
      strictCodec('string', z.string().optional()),
    ),
    remoteDescriptor(
      'getDetail',
      {
        id: strictCodec('string', z.string()),
        preset: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#ToolDetail', toolDetail$schema.optional()),
    ),
    remoteDescriptor(
      'getSearchMetadata',
      {
        id: strictCodec('string', z.string()),
        kind: strictCodec('CapabilityKind', z.union([z.literal('tool'), z.literal('skill')])),
      },
      strictCodec('SearchMetadata | undefined', searchMetadata$schema.optional()),
    ),
    remoteDescriptor(
      'updateSearchMetadata',
      {
        input: strictCodec('SearchMetadataUpdate', searchMetadataUpdate$schema),
      },
      strictCodec('void', z.undefined()),
    ),
    remoteDescriptor('getSearchSettings', {}, strictCodec('SearchSettingsData', z.object({
      summaryMaxChars: z.number(), descriptions: z.record(z.string(), z.string()),
    }))),
    remoteDescriptor('importSearchSettings', { input: strictCodec('SearchSettingsData', z.object({
      summaryMaxChars: z.number(), descriptions: z.record(z.string(), z.string()),
    })) }, strictCodec('void', z.undefined())),
    remoteDescriptor(
      'updateSummaryMaxChars',
      {
        value: strictCodec('number', z.number()),
      },
      strictCodec('void', z.undefined()),
    ),
    remoteDescriptor(
      'getCatalogDocs',
      {
        preset: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#CatalogDocs', catalogDocs$schema),
    ),
    remoteDescriptor(
      'listLocations',
      {},
      strictCodec('@daweifu/capability-menu#McpLocation[]', z.array(mcpLocation$schema)),
    ),
    remoteDescriptor(
      'addLocation',
      {
        input: strictCodec('@daweifu/capability-menu#McpInput', mcpInput$schema),
      },
      strictCodec('string', z.string()),
    ),
    remoteDescriptor(
      'removeLocation',
      {
        id: strictCodec('string', z.string()),
      },
      strictCodec('boolean', z.boolean()),
    ),
    remoteDescriptor(
      'updateLocation',
      {
        id: strictCodec('string', z.string()),
        input: strictCodec('@daweifu/capability-menu#McpUpdateInput', mcpUpdateInput$schema),
      },
      strictCodec('boolean', z.boolean()),
    ),
    remoteDescriptor(
      'listSkillLocations',
      {},
      strictCodec('@daweifu/capability-menu#SkillLocation[]', z.array(skillLocation$schema)),
    ),
    remoteDescriptor(
      'addSkillLocation',
      {
        dir: strictCodec('string', z.string()),
        projectPath: strictCodec('string', z.string().optional()),
      },
      strictCodec('string', z.string()),
    ),
    remoteDescriptor(
      'importSkillFromGitHub',
      {
        url: strictCodec('string', z.string()),
        projectPath: strictCodec('string', z.string().optional()),
      },
      strictCodec('string', z.string()),
    ),
    remoteDescriptor(
      'removeSkillLocation',
      {
        name: strictCodec('string', z.string()),
        entryDir: strictCodec('string', z.string().optional()),
      },
      strictCodec('boolean', z.boolean()),
    ),
    remoteDescriptor(
      'adoptSkillLocation',
      {
        name: strictCodec('string', z.string()),
      },
      strictCodec('string', z.string()),
    ),
    remoteDescriptor(
      'updateSkillLocation',
      {
        name: strictCodec('string', z.string()),
        dir: strictCodec('string', z.string()),
        entryDir: strictCodec('string', z.string().optional()),
      },
      strictCodec('boolean', z.boolean()),
    ),
    remoteDescriptor(
      'dissociateGitHubSkillSource',
      {
        name: strictCodec('string', z.string()),
        entryDir: strictCodec('string', z.string().optional()),
      },
      strictCodec('boolean', z.boolean()),
    ),
    remoteDescriptor(
      'checkSkillUpdate',
      {
        name: strictCodec('string', z.string()),
        entryDir: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#SkillUpdateStatus', skillUpdateStatus$schema),
    ),
    remoteDescriptor(
      'updateSkillFromGitHub',
      {
        name: strictCodec('string', z.string()),
        entryDir: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#SkillUpdateResult', z.object({ revision: z.string() })),
    ),
    remoteDescriptor(
      'associateGitHubSkillSource',
      {
        name: strictCodec('string', z.string()),
        url: strictCodec('string', z.string()),
        entryDir: strictCodec('string', z.string().optional()),
      },
      strictCodec('@daweifu/capability-menu#SkillUpdateStatus', skillUpdateStatus$schema),
    ),
    remoteDescriptor('catalogVersion', {}, strictCodec('number', z.number())),
  ],
}

export default TYPERT_REMOTE
