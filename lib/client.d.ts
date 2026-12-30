window.__ModuleLoader__.load({ id: "@daweifu/capability-menu", factory: (require) => {
var module = { exports: {} };
var exports = module.exports;

import { Context } from "@deepseek-ai/cordis";
import "react";
import z from "@deepseek-ai/schemastery";
import { ScopeKey } from "@deepseek-ai/dsh-scope";
import { JsonSchemaNode } from "@deepseek-ai/dsh-tools";
import { Agent } from "@deepseek-ai/dsh-agent";
import "@deepseek-ai/dsh-system-prompt";
import { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";
import { BuiltInPresetCopyKey, PresetDisplaySource } from "@deepseek-ai/dsh-agent-preset-registry/types";
//#region src/registry.d.ts
/**
 * Kinds of capability the catalog can hold.
 * - `tool`:   action capability — executes a concrete action (an MCP tool or a
 *   harness-native tool cataloged under the reserved `built-in` server).
 * - `skill`:  action capability — loads the method/instructions for a task.
 */
type CapabilityKind = 'tool' | 'skill';
/**
 * Stable invocation actions a capability can declare. Each kind maps to one
 * canonical action; a new kind only deserves a new value here when it
 * introduces a new action (not a new flavor of an existing one).
 * `execute` = run the concrete action (a tool — MCP or native — via `ctx.tools.execute`);
 * `load`    = load the method/instructions (a skill).
 */
type CapabilityAction = 'execute' | 'load';
/** Capability-stable origin metadata used by search filters and detail views. */
interface CapabilityOrigin {
  /** Human/namespace label: an MCP server name, the reserved `built-in` for native tools, or a skill provider. */
  readonly provider: string;
  /** Server namespace, present only for `kind: 'tool'` (`built-in` for native tools). */
  readonly serverName?: string;
  /** Local skill path, present only for `kind: 'skill'`. */
  readonly path?: string;
  /** Skill source root label (`project-dsh`/`user-agents`/…), present only for skills. */
  readonly source?: string;
  /**
   * Agent preset whose standing scope this skill was collected from, present
   * only for skills that live in a preset layer.
   *
   * A preset's own `skill-filesystem` mounts its `skills/` directory through
   * `customSkillDirs`, so such a skill is labelled `source: 'custom'` — the
   * same label a user-configured `customSkillDirs` entry gets. The source
   * label therefore cannot tell the two apart; this field is what the
   * management surface groups on ("预设技能" vs. a user's custom root).
   */
  readonly preset?: string;
}
/** Objective and subjective usage statistics, written back from `tools/result`. */
interface CapabilityStats {
  readonly uses: number;
  readonly successes: number;
  readonly failures: number;
  readonly totalMs: number;
  readonly lastUsedAt?: number;
}
/** One indexed capability. */
interface CapabilityRecord {
  /** Stable identifier: `mcp__<server>__<raw>`, a native tool name, or a bare skill name. */
  readonly id: string;
  readonly kind: CapabilityKind;
  /** The canonical invocation action(s) this capability exposes. */
  readonly actions: readonly CapabilityAction[];
  /** Model-facing name (the tool name or skill name without prefix). */
  readonly name: string;
  readonly description: string;
  /** Skill-only extra routing guidance. */
  readonly whenToUse?: string;
  readonly origin: CapabilityOrigin;
  /** Full parameter schema (MCP inputSchema / empty object for skills). */
  readonly parameters: JsonSchemaNode;
  readonly invocation: {
    modelInvocable: boolean;
    userInvocable: boolean;
  };
  readonly tags: readonly string[];
  readonly stats: CapabilityStats;
  /** Token-trimmed short description used by `meta_search` list mode. */
  readonly summary: string;
}
/** Lightweight list-mode projection of one capability (no full schema). */
interface CapabilitySummary {
  readonly id: string;
  readonly kind: CapabilityKind;
  readonly name: string;
  readonly summary: string;
  readonly server?: string;
  /** Skill source root label, present only for `kind: 'skill'`. */
  readonly source?: string;
  /** Agent preset id, present only for skills collected from a preset scope. */
  readonly preset?: string;
  readonly path?: string;
  readonly tags: readonly string[];
  readonly success_rate?: number;
  readonly uses: number;
}
/** Full detail projection, including the parameter schema. */
interface CapabilityDetail {
  readonly id: string;
  readonly kind: CapabilityKind;
  readonly actions: readonly CapabilityAction[];
  readonly name: string;
  readonly description: string;
  readonly whenToUse?: string;
  readonly parameters: JsonSchemaNode;
  readonly output?: JsonSchemaNode;
  readonly origin: CapabilityOrigin;
  readonly tags: readonly string[];
  readonly stats: CapabilityStats;
}
/** Search filter options. */
interface MetaSearchOptions {
  readonly kind?: CapabilityKind | 'all';
  readonly server?: string | undefined;
  readonly tag?: string | undefined;
  /** Maximum number of results to return. */
  readonly maxResults?: number;
  /** Zero-based result offset. */
  readonly offset?: number;
  /**
   * Viewing scope. Retained for caller ergonomics and optional authorization
   * checks, but the policy does NOT use it to filter visibility — On-demand
   * capabilities must remain searchable regardless of the caller's projection.
   */
  readonly scope?: ScopeKey | undefined;
  /** Query string for keyword matching; only matches are returned, with exact id/name first. */
  readonly query?: string;
  /** Exact capability id. */
  readonly id?: string;
  /** Whether to include the full body for skills in `getDetail` (default false). */
  readonly detailIncludesBody?: boolean;
}
/** Runtime detail resolution context. */
interface MetaLookupContext {
  readonly cwd?: string | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly scope?: ScopeKey | undefined;
}
/** One direct child in a skill directory listing. */
interface SkillDirEntry {
  readonly name: string;
  readonly type: 'file' | 'directory';
}
interface CapabilityDiagnostics {
  readonly unavailableSkills: readonly {
    readonly name: string;
    readonly source: string;
    readonly preset?: string;
  }[];
  readonly shadowedSkills: readonly {
    readonly name: string;
    readonly selectedFrom: string;
    readonly shadowedFrom: string;
  }[];
  readonly brokenPresets: readonly {
    readonly id: string;
    readonly reason: string;
  }[];
  readonly unbrowseableSkills: readonly {
    readonly name: string;
    readonly reason: string;
  }[];
  readonly undocumentedSkills: readonly {
    readonly name: string;
    readonly summary: string;
  }[];
  readonly catalog: {
    readonly state: 'empty' | 'ready';
    readonly count: number;
  };
}
/** User-owned text used only for discovery; the provider's definition stays intact. */
interface SearchMetadata {
  readonly id: string;
  readonly kind: CapabilityKind;
  readonly defaultDescription: string;
  readonly description?: string;
  readonly maxChars: number;
}
interface SearchMetadataUpdate {
  readonly id: string;
  readonly kind: CapabilityKind;
  /** Empty or provider-identical text restores the provider-derived description. */
  readonly description: string;
}
/** The `ctx.capability` service surface. */
interface CapabilityService {
  /** Enumerate the current catalog (optionally filtered). */
  search(options?: MetaSearchOptions): CapabilitySummary[];
  /**
   * Resolve one record by id, or undefined. Pass `kind` when the caller knows
   * it (tools and skills may share a bare name, e.g. a skill named `bash`);
   * without `kind` a same-name tool/skill pair resolves to undefined.
   */
  get(id: string, kind?: CapabilityKind): CapabilityRecord | undefined;
  /**
   * Resolve one record's full detail (schema, output; skill body optional).
   * `kind` has the same disambiguation semantics as {@link get}.
   */
  getDetail(id: string, kind?: CapabilityKind, context?: MetaLookupContext): Promise<CapabilityDetail | undefined>;
  /**
   * List a skill's directory children (one level deep). The directory is
   * resolved from the skill's own provider path, never from caller input;
   * `relPath` (optional, relative to the skill root) descends into a child
   * directory.
   */
  listSkillDir(id: string, relPath?: string): Promise<SkillDirEntry[] | undefined>;
  /**
   * Read a text file inside a skill's directory, addressed by a relative path
   * that is resolved against and confined to the skill root. Binary files
   * (content containing NUL) return undefined.
   */
  readSkillFile(id: string, relPath: string): Promise<string | undefined>;
  /**
   * Indexed skills whose provider exposes a filesystem directory, as
   * `{ name, skillDir }` where `skillDir` is `<entryDir>/<name>`.
   */
  skillDirs(): ReadonlyArray<{
    readonly name: string;
    readonly skillDir: string;
    readonly source?: string;
  }>;
  diagnostics(): CapabilityDiagnostics;
  /** Return the current number of indexed capabilities. */
  size(): number;
  /**
   * Monotonic catalog version. It advances only when a rebuild finishes
   * applying, so a caller that compares two samples learns "the catalog really
   * moved" without re-reading the rows — which is what lets the management UI
   * poll a single number instead of `classifyAll` on every tick.
   *
   * Not guaranteed to increase across a plugin restart (the counter is
   * in-process), so compare with `!==`, never with `>`.
   */
  version(): number;
  /**
   * Rebuild the catalog from the current tool/skill registries; resolves when
   * done. In production the registry rebuilds automatically on `tools/change`
   * / `skills/change`; this public handle is for tests and external orchestrators
   * that want to force a rebuild.
   */
  refresh(): Promise<void>;
  /**
   * Ask for a rebuild without waiting for it. The scheduler coalesces bursts,
   * so a caller that changes something repeatedly (the management UI cycling
   * a classification) triggers one rebuild, not one per call.
   */
  requestRefresh(): void;
  getSearchMetadata(id: string, kind: CapabilityKind): SearchMetadata | undefined;
  updateSearchMetadata(input: SearchMetadataUpdate): Promise<void>;
  summaryMaxChars(): number;
  searchSettingsEnabled(): boolean;
  updateSummaryMaxChars(value: number): Promise<void>;
}
declare module '@deepseek-ai/cordis' {
  interface Context {
    capability: CapabilityService;
  }
}
//#endregion
//#region src/policy-rules.d.ts
/**
 * Canonical policy classes, mirroring the registry's `CapabilityKind`.
 *
 * - `resident`: the capability is on the dsh-native exposure surface — tools in
 *   the step's request `tools` payload, skills in the
 *   `<available_skills>` catalog — so the model can call/load it single-hop.
 * - `on-demand`: absent from the native surface but discoverable in the
 *   persistent meta registry; the model reaches it via `meta_search` then
 *   `meta_invoke` (catalog-resident, load/execute on demand).
 * - `disabled`: neither resident nor discoverable nor executable.
 */
type CapabilityClass = 'resident' | 'on-demand' | 'disabled';
/**
 * A single classify rule: an exact name or a `*`-glob pattern.
 * A pattern matches a capability id (`mcp__<server>__<raw>`, a native tool
 * name, or a bare skill name) or a server name (`server:<name>`).
 */
interface PolicyRule {
  /** Whether the rule is a literal exact name (`*` free) or a glob pattern. */
  readonly wildcard: boolean;
  /** The normalized pattern/literal this rule represents. */
  readonly pattern: string;
  /** When non-empty, this rule only applies to the given capability kind. */
  readonly kind?: CapabilityKind;
  /** When `'server'`, the pattern is matched against the server name only. */
  readonly target: 'id' | 'server';
}
/**
 * Per-kind explicit configuration. `resident`/`on-demand`/`disabled` are
 * ordered lists of exact-name / glob rules. Empty lists mean "nothing
 * explicitly classified", so the default (`resident`) applies.
 */
interface CapabilitySetConfig {
  /** Explicitly-Resident rule list (exact name or glob). */
  resident?: string[];
  /** Explicitly-On-demand rule list (exact name or glob). */
  'on-demand'?: string[];
  /** Explicitly-Disabled rule list (exact name or glob); wins over everything. */
  disabled?: string[];
}
/** A compiled rule set for one capability kind. */
interface CompiledCapabilityRules {
  readonly resident: readonly PolicyRule[];
  readonly onDemand: readonly PolicyRule[];
  readonly disabled: readonly PolicyRule[];
}
//#endregion
//#region src/location-types.d.ts
interface SkillUpdateStatus$1 {
  readonly status: 'current' | 'available' | 'modified' | 'unmanaged';
  readonly name: string;
  readonly entryDir: string;
  readonly sourceUrl?: string;
  readonly latestCommitUrl?: string;
  readonly latestCommitRevision?: string;
  readonly latestCommitSubject?: string;
  readonly installedRevision?: string;
  readonly latestRevision?: string;
  readonly changedFiles?: readonly string[];
  readonly compareUrl?: string;
  readonly gitManaged?: boolean;
}
/** One MCP server, as declared in the patch file. */
interface McpLocation$1 {
  /** Patch row id (e.g. `mcp-gongfeng`). */
  readonly id: string;
  readonly serverName: string;
  readonly transport: 'stdio' | 'streamable-http';
  readonly disabled: boolean;
  /** stdio: executable, argv, extra environment, working directory. */
  readonly command?: string;
  readonly args?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly cwd?: string;
  /** streamable-http: endpoint and extra request headers (auth lives here). */
  readonly url?: string;
  readonly headers?: Readonly<Record<string, string>>;
  /** Per-tool-call timeout in milliseconds (`dsh-mcp-client` default 60000). */
  readonly toolCallTimeoutMs?: number;
}
/** Which skill root an entry lives in. */
type SkillRootKind = 'user' | 'project';
/** One skill entry under a managed skill root. */
interface SkillLocation$1 {
  /**
   * The entry's own name — the symlink or directory under `entryDir`. This is
   * what remove and update address, and it is *not* necessarily the skill's
   * name: `addSkill` derives the link name from the source directory's basename.
   */
  readonly name: string;
  /**
   * The name the skill declares in its own `SKILL.md` frontmatter. That is the
   * identity dsh keys the skill by, and what the capability panel's rows are
   * named, so it is the field to match a row against. Absent when the manifest
   * cannot be read — there is no declared name to disagree with `name` then.
   */
  readonly skillName?: string;
  /** The entry itself: `<entryDir>/<name>`, a symlink or a real directory. */
  readonly path: string;
  /** True when the entry is a symlink to a directory outside the skill root. */
  readonly linked: boolean;
  /**
   * False when dsh would not load the entry: no `SKILL.md`, or a frontmatter
   * that is not a YAML mapping with a kebab-case `name` and a `description`.
   */
  readonly valid: boolean;
  /** `user` for the default root, `project` for a project's own skill root. */
  readonly root: SkillRootKind;
  /**
   * The skills directory holding the entry (`…/.dsh/skills` or
   * `…/.agents/skills`). Opaque to callers: pass it back to update or remove,
   * rather than rebuilding it from parts.
   */
  readonly entryDir: string;
  /** The directory the entry points at, with symlinks resolved. */
  readonly target?: string;
}
/**
 * Input for editing a declared MCP server. `serverName` is deliberately absent:
 * it is the row's identity and is baked into every `mcp__<serverName>__<tool>`
 * name, session history and permission rule, so editing must not change it.
 */
type McpUpdateInput$1 = Omit<McpInput$1, 'serverName'>;
/** Input for registering a new MCP server. */
interface McpInput$1 {
  readonly serverName: string;
  readonly transport: 'stdio' | 'streamable-http';
  readonly command?: string;
  readonly args?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly cwd?: string;
  readonly url?: string;
  readonly headers?: Readonly<Record<string, string>>;
  /** Per-tool-call timeout in milliseconds; omit to use the dsh default. */
  readonly toolCallTimeoutMs?: number;
}
//#endregion
//#region src/policy.d.ts
/** Resident / On-demand / Disabled projection policy configuration. */
interface Config {
  /** Tool classification: `tools.resident` / `tools.on-demand` / `tools.disabled`. */
  tools?: CapabilitySetConfig;
  /** Skill classification: `skills.resident` / `skills.on-demand` / `skills.disabled`. */
  skills?: CapabilitySetConfig;
  /**
   * Tool names that are ALWAYS kept resident and can never be classified
   * On-demand or Disabled. Default `[meta_search, meta_invoke]`.
   */
  metaTools?: string[];
  /**
   * Patch file holding the MCP server rows the 能力菜单 UI manages. Defaults
   * to the home-level layer (`~/.dsh/cordis.patch.yml`) — the same file as any
   * hand-written `@deepseek-ai/dsh-mcp-client` rows, so both are managed in one
   * place. dsh owns the mounting; this plugin only edits the file.
   */
  patchFile?: string;
  /** Skill root that UI skill registration links into. Defaults to `~/.dsh/skills`. */
  skillsDir?: string;
  /** UI tier moves; defaults beside `patchFile`, outside dsh's watched patch paths. */
  stateFile?: string;
  /** Milliseconds to coalesce tier changes before persisting them. */
  persistDebounceMs?: number;
}
/** Validate and default the policy configuration. */
declare const Config: z<Config>;
/**
 * One capability's classification, as surfaced to a management UI.
 * `class` is the machine-facing value; `classLabel` is a human-friendly
 * display that ties the residency strategy to the model-facing relationship.
 */
interface CapabilityClassification {
  readonly id: string;
  readonly kind: CapabilityKind;
  /** Model-facing name (tool name or skill bare name). */
  readonly name: string;
  /** Server namespace for tools (`built-in` for harness-native tools); undefined for skills. */
  readonly server?: string;
  /** Skill source root label, present only for skills. */
  readonly source?: string;
  /**
   * Agent preset this skill belongs to, present only for skills collected from
   * a preset's standing scope. The management surface uses it to group preset
   * skills and to keep "纳入管理" (which would globalise the skill) off them.
   */
  readonly preset?: string;
  /**
   * The skill's own directory on disk, present only for skills whose provider
   * has one. The 纳入管理 confirmation shows it so the operator sees which
   * directory is about to be linked, not just the root it came from.
   */
  readonly path?: string;
  readonly class: CapabilityClass;
  /** Human-friendly display label for the classification. */
  readonly classLabel: string;
  /** True when this capability is a mandatory meta tool (always Resident). */
  readonly policySource?: string;
  readonly mandatory: boolean;
}
/**
 * The `ctx.capabilityPolicy` service surface.
 */
interface CapabilityPolicyService {
  /** Wait for one-time migration before management reads or writes. */
  ready(): Promise<void>;
  /** Classify a tool by its public name (`mcp__<server>__<raw>` or meta tool). */
  classifyTool(name: string, context?: PolicyContext): CapabilityClass;
  /** Classify a skill by its bare name. */
  classifySkill(name: string, context?: PolicyContext): CapabilityClass;
  /** True when a tool is Resident (or a mandatory meta tool). */
  isResidentTool(name: string, context?: PolicyContext): boolean;
  /** True when a skill is Resident. */
  isResidentSkill(name: string, context?: PolicyContext): boolean;
  /** True when a tool is Disabled. */
  isDisabledTool(name: string, context?: PolicyContext): boolean;
  /** True when a skill is Disabled. */
  isDisabledSkill(name: string, context?: PolicyContext): boolean;
  /**
   * True when a capability (by id and `kind`) is Disabled. `kind` disambiguates
   * a bare name shared by a tool and a skill.
   */
  isDisabledCapability(id: string, kind?: CapabilityKind, context?: PolicyContext): boolean;
  /** Tool names that are always kept Resident. */
  metaTools(): readonly string[];
  /** Resolve a capability's id to a class; pass `kind` to disambiguate a bare name. */
  classifyCapability(id: string, kind?: CapabilityKind, context?: PolicyContext): CapabilityClass;
  /** Compiled legacy global rules; use classifyCapability for a mode's effective tier. */
  toolRules(): CompiledCapabilityRules;
  skillRules(): CompiledCapabilityRules;
  /** Explicit choices for a mode, or legacy global choices for an empty preset. */
  getOverrides(preset: string): PolicyOverrides;
  setOverrides(preset: string, changes: {
    kind: 'tools' | 'skills' | 'servers';
    id: string;
    tier: CapabilityClass | null;
  }[]): Promise<void>;
  setModePolicies(batches: {
    preset: string;
    changes: PolicyEdit[];
  }[], validate?: () => Promise<void>): Promise<void>;
  /** Legacy global config, isolated from independent mode policies. */
  getConfig(): Config;
  /** Update legacy global rules; mode edits use setOverrides instead. */
  updateConfig(partial: Partial<Config>): Promise<void>;
  /**
   * Classify every capability currently indexed by `ctx.capability` (the
   * registry sibling). Returns an empty array when the registry is not mounted.
   */
  classifyAll(context?: PolicyContext): readonly CapabilityClassification[];
  /** MCP servers declared in the patch file, in file order. */
  listLocations(): Promise<McpLocation$1[]>;
  /** Declare a new MCP server. Rejects a duplicate `serverName`. */
  addLocation(input: McpInput$1): Promise<string>;
  /** Remove a declared MCP server. */
  removeLocation(id: string): Promise<boolean>;
  /** Replace a declared server's connection config (`serverName` is immutable). */
  updateLocation(id: string, input: McpUpdateInput$1): Promise<boolean>;
  /** Skill entries under the user root, plus project entries the skill index knows about. */
  listSkillLocations(): Promise<SkillLocation$1[]>;
  /**
   * Register a skill directory by linking it into the user root, or into
   * `<projectRoot>/.dsh/skills` when `projectPath` names a path inside a project
   * (the project root is derived from it the way dsh derives it). Returns the
   * entry path actually written.
   */
  addSkillLocation(dir: string, projectPath?: string): Promise<string>;
  /** Import one public GitHub skill subdirectory into a managed skill root. */
  importSkillFromGitHub(url: string, projectPath?: string): Promise<string>;
  /** Unregister a skill entry; `entryDir` addresses a project entry, omit it for the user root. */
  removeSkillLocation(name: string, entryDir?: string): Promise<boolean>;
  /** Repoint a registered skill entry at a different directory. */
  updateSkillLocation(name: string, dir: string, entryDir?: string): Promise<boolean>;
  dissociateGitHubSkillSource(name: string, entryDir?: string): Promise<boolean>;
  checkSkillUpdate(name: string, entryDir?: string): Promise<SkillUpdateStatus$1>;
  associateGitHubSkillSource(name: string, url: string, entryDir?: string): Promise<SkillUpdateStatus$1>;
  updateSkillFromGitHub(name: string, entryDir?: string): Promise<{
    revision: string;
  }>;
}
declare module '@deepseek-ai/cordis' {
  interface Context {
    capabilityPolicy: CapabilityPolicyService;
  }
}
//#endregion
//#region src/preset-policy.d.ts
interface PolicyOverrides {
  tools: Record<string, CapabilityClass>;
  skills: Record<string, CapabilityClass>;
  servers: Record<string, CapabilityClass>;
}
type PolicyContext = Agent | string | undefined;
//#endregion
//#region src/policy-defaults.d.ts
type PolicyEdit = {
  kind: 'tools' | 'skills' | 'servers';
  id: string;
  tier: CapabilityClass | null;
};
interface SkillSyncPreview {
  source: string;
  targets: {
    preset: string;
    changes: {
      id: string;
      before: CapabilityClass;
      after: CapabilityClass;
    }[];
    skipped: string[];
    counts: Record<CapabilityClass, number>;
  }[];
  /** Exact preview fingerprint; changed policies/catalogs require another preview. */
  revision: string;
}
//#endregion
//#region src/policy-snapshot.d.ts
declare const POLICY_SNAPSHOT_TIERS: readonly ["resident", "on-demand", "disabled"];
type PolicySnapshotTier = (typeof POLICY_SNAPSHOT_TIERS)[number];
/** Explicit tool and skill tiers stored for one mode, grouped by capability kind. */
interface PolicyChoiceMaps {
  tools: Record<string, PolicySnapshotTier>;
  skills: Record<string, PolicySnapshotTier>;
}
//#endregion
//#region src/client/remote.d.ts
/** Explicit tier edit within one mode. */
interface PolicyChoice {
  kind: 'tools' | 'skills';
  id: string;
  tier: 'resident' | 'on-demand' | 'disabled';
}
interface CapabilityRow {
  readonly policySource?: string;
  readonly id: string;
  readonly kind: 'tool' | 'skill';
  readonly name: string;
  readonly server?: string;
  /** Skill source root label (`project-dsh`/`user-agents`/…), present only for skills. */
  readonly source?: string;
  /**
   * Agent preset id, present only for skills that live in a preset's own layer.
   * The source label is `custom` for these as well, so this is what tells a
   * preset skill apart from one in a user-configured `customSkillDirs` root.
   */
  readonly preset?: string;
  /** The skill's own directory on disk, present only for skills whose provider has one. */
  readonly path?: string;
  readonly class: 'resident' | 'on-demand' | 'disabled';
  readonly classLabel?: string;
  readonly mandatory: boolean;
}
/** Current exposure rules and the live on-demand search summaries. */
interface CatalogDocs {
  /** Effective rule configuration in YAML. */
  readonly policyYaml: string;
  readonly summaryMaxChars: number;
  readonly searchSettingsEnabled: boolean;
  readonly onDemand: readonly {
    readonly id: string;
    readonly kind: 'tool' | 'skill';
    readonly summary: string;
    readonly server?: string;
  }[];
}
interface SelfUpdateStatus {
  readonly current: string;
  readonly latest: string;
  readonly updateAvailable: boolean;
  readonly updatable: boolean;
  readonly reason?: 'local' | 'non-registry' | 'profile-unavailable';
  readonly sourcePath?: string;
}
/** One direct child in a skill directory listing. */
interface SkillFileEntry {
  readonly name: string;
  readonly type: 'file' | 'directory';
}
/** Full detail projection of one capability (schema, description, stats). */
interface ToolDetail {
  readonly id: string;
  readonly kind: 'tool' | 'skill';
  readonly actions: readonly string[];
  readonly name: string;
  readonly description: string;
  readonly whenToUse?: string;
  readonly skillContent?: string;
  readonly parameters: Record<string, unknown>;
  readonly output?: Record<string, unknown>;
  readonly origin: {
    readonly provider: string;
    readonly serverName?: string;
    readonly path?: string;
    readonly source?: string;
    readonly preset?: string;
  };
  readonly tags: readonly string[];
  readonly stats: {
    readonly uses: number;
    readonly successes: number;
    readonly failures: number;
    readonly totalMs: number;
    readonly lastUsedAt?: number;
  };
}
/** One MCP server declared in the patch file. */
interface McpLocation {
  readonly id: string;
  readonly serverName: string;
  readonly transport: 'stdio' | 'streamable-http';
  readonly disabled: boolean;
  readonly command?: string;
  readonly args?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly cwd?: string;
  readonly url?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly toolCallTimeoutMs?: number;
}
/** One skill entry under a managed skill root (the user root or a project's). */
interface SkillLocation {
  /** The entry's own name under `entryDir`; what update and remove address. */
  readonly name: string;
  /** The name the skill declares in its `SKILL.md` — dsh's identity for it, and what a capability row is named. */
  readonly skillName?: string;
  readonly path: string;
  readonly linked: boolean;
  readonly valid: boolean;
  /** `user` for the default root, `project` for a project's own skill root. */
  readonly root: 'user' | 'project';
  /** The skills directory holding the entry; pass it back to update or remove. */
  readonly entryDir: string;
  /** The directory the entry points at, with symlinks resolved. */
  readonly target?: string;
}
interface SkillUpdateStatus {
  readonly status: 'current' | 'available' | 'modified' | 'unmanaged';
  readonly name: string;
  readonly entryDir: string;
  readonly sourceUrl?: string;
  readonly latestCommitUrl?: string;
  readonly latestCommitRevision?: string;
  readonly latestCommitSubject?: string;
  readonly installedRevision?: string;
  readonly latestRevision?: string;
  readonly changedFiles?: readonly string[];
  readonly compareUrl?: string;
  readonly gitManaged?: boolean;
}
/** Input for registering a new MCP server. */
interface McpInput {
  readonly serverName: string;
  readonly transport: 'stdio' | 'streamable-http';
  readonly command?: string;
  readonly args?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly cwd?: string;
  readonly url?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly toolCallTimeoutMs?: number;
}
/** Input for editing a declared server (`serverName` is immutable). */
type McpUpdateInput = Omit<McpInput, 'serverName'>;
/** Typed browser calls; optional compatibility methods are selected by the UI adapter. */
interface CapabilityPolicyMethods {
  previewSkillSync: (source: string, targets: string[]) => Promise<RemoteResult<SkillSyncPreview>>;
  syncSkills: (source: string, targets: string[], revision: string) => Promise<RemoteResult<void>>;
  checkSelfUpdate: () => Promise<RemoteResult<SelfUpdateStatus>>;
  installSelfUpdate: (version: string) => Promise<RemoteResult<void>>;
  switchSelfToNpm: (version: string) => Promise<RemoteResult<void>>;
  setPolicyChoices: (preset: string, changes: PolicyChoice[]) => Promise<RemoteResult<void>>;
  getPolicyChoices: (preset: string) => Promise<RemoteResult<PolicyChoiceMaps>>;
  classifyAll: (preset?: string) => Promise<RemoteResult<CapabilityRow[]>>;
  getDiagnostics: () => Promise<RemoteResult<CapabilityDiagnostics>>;
  refresh: () => Promise<RemoteResult<void>>;
  catalogVersion: () => Promise<RemoteResult<number>>;
  listSkillDir: (id: string, relPath?: string) => Promise<RemoteResult<SkillFileEntry[] | undefined>>;
  readSkillFile: (id: string, relPath: string) => Promise<RemoteResult<string | undefined>>;
  getDetail: (id: string, preset?: string) => Promise<RemoteResult<ToolDetail | undefined>>;
  getSearchMetadata: (id: string, kind: 'tool' | 'skill') => Promise<RemoteResult<SearchMetadata | undefined>>;
  updateSearchMetadata: (input: SearchMetadataUpdate) => Promise<RemoteResult<void>>;
  updateSummaryMaxChars: (value: number) => Promise<RemoteResult<void>>;
  getCatalogDocs: (preset?: string) => Promise<RemoteResult<CatalogDocs>>;
  listLocations: () => Promise<RemoteResult<McpLocation[]>>;
  addLocation: (input: McpInput) => Promise<RemoteResult<string>>;
  removeLocation: (id: string) => Promise<RemoteResult<boolean>>;
  updateLocation: (id: string, input: McpUpdateInput) => Promise<RemoteResult<boolean>>;
  listSkillLocations: () => Promise<RemoteResult<SkillLocation[]>>;
  addSkillLocation: (dir: string, projectPath?: string) => Promise<RemoteResult<string>>;
  importSkillFromGitHub: (url: string, projectPath?: string) => Promise<RemoteResult<string>>;
  removeSkillLocation: (name: string, entryDir?: string) => Promise<RemoteResult<boolean>>;
  adoptSkillLocation: (name: string) => Promise<RemoteResult<string>>;
  updateSkillLocation: (name: string, dir: string, entryDir?: string) => Promise<RemoteResult<boolean>>;
  dissociateGitHubSkillSource: (name: string, entryDir?: string) => Promise<RemoteResult<boolean>>;
  checkSkillUpdate: (name: string, entryDir?: string) => Promise<RemoteResult<SkillUpdateStatus>>;
  associateGitHubSkillSource: (name: string, url: string, entryDir?: string) => Promise<RemoteResult<SkillUpdateStatus>>;
  updateSkillFromGitHub: (name: string, entryDir?: string) => Promise<RemoteResult<{
    revision: string;
  }>>;
}
type CapabilityPolicyRoutes = { [K in keyof CapabilityPolicyMethods as `capabilityPolicy/${K}`]: CapabilityPolicyMethods[K]; };
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespace$6361706162696c697479506f6c696379 extends CapabilityPolicyMethods {}
  interface TypertRemoteMap extends CapabilityPolicyRoutes {}
}
//#endregion
//#region src/client/catalog-client.d.ts
/** Snapshot of the management surface. */
interface CapabilitySnapshot {
  readonly rows: readonly CapabilityRow[];
  /** Retained for API compatibility; catalog reads do not populate diagnostics. */
  readonly diagnostics?: CapabilityDiagnostics;
}
/** The Host `capabilityPolicy` remote face (generated contribution). */
interface CapabilityPolicyRemote extends Omit<CapabilityPolicyMethods, 'setPolicyChoices' | 'getDiagnostics' | 'previewSkillSync' | 'syncSkills'>, Partial<Pick<CapabilityPolicyMethods, 'setPolicyChoices' | 'getDiagnostics' | 'previewSkillSync' | 'syncSkills'>> {}
//#endregion
//#region src/client/current-preset.d.ts
/** Narrow rc.5 sessions.list contract; mainView excludes background/subagent sessions. */
interface SessionSource {
  getSnapshot(): {
    byId: Record<string, {
      id: string;
      retainedBy: {
        mainView?: number;
      };
      projectionValues?: Record<string, unknown>;
    }>;
  };
  subscribe(listener: () => void): () => void;
}
//#endregion
//#region src/client/mode-names.d.ts
/** Read-only host names. Policy identity always remains the original preset id. */
declare class ModeNames {
  private read;
  private t;
  private rows;
  private listeners;
  private version;
  private loading;
  constructor(read: () => Promise<readonly PresetDisplaySource[]>, t: (key: BuiltInPresetCopyKey) => string);
  getSnapshot: () => number;
  subscribe: (listener: () => void) => (() => void);
  get ids(): string[];
  name: (id: string) => string;
  load: () => Promise<void>;
}
//#endregion
//#region src/client/policy-save-queue.d.ts
/** Coalesce clicks, serialize writes, and retain failed changes for explicit retry. */
declare class PolicySaveQueue {
  private save;
  private changed;
  private delay;
  private pending;
  private timer;
  private writing;
  private inFlight;
  revision: number;
  error: unknown;
  constructor(save: (changes: PolicyChoice[]) => Promise<void>, changed: () => void, delay?: number);
  get dirty(): boolean;
  get choices(): PolicyChoice[];
  enqueue(changes: PolicyChoice[]): void;
  flush(): Promise<void>;
}
//#endregion
//#region src/client/preset-policy-saves.d.ts
/** Plugin-owned queues outlive panels and navigation. Every write captures its preset. */
declare class PresetPolicySaves {
  private remote;
  private queues;
  private listeners;
  private version;
  constructor(remote: () => CapabilityPolicyRemote);
  getSnapshot: () => number;
  subscribe: (listener: () => void) => (() => void);
  forPreset(preset: string): PolicySaveQueue;
  get failures(): [string, PolicySaveQueue][];
  get dirty(): boolean;
  flush(): Promise<void>;
}
//#endregion
//#region src/client/remote-mount.d.ts
type RemoteMountState<T> = {
  status: 'loading';
} | {
  status: 'ready';
  remote: T;
} | {
  status: 'error';
  error: string;
};
interface RemoteMount<T> {
  start(): void;
  dispose(): void;
  getSnapshot(): RemoteMountState<T>;
  subscribe(listener: () => void): () => void;
}
//#endregion
//#region src/client/capability-ui.d.ts
/** Props injected by the settings.section registration (see index.ts). */
interface CapabilitySectionInjected {
  remoteMount: RemoteMount<CapabilityPolicyRemote>;
  sessions: SessionSource;
  policySaves: PresetPolicySaves;
  modeNames: ModeNames;
  t(key: CapabilityKey, params?: Record<string, unknown>): string;
  /**
   * Subscribe to signals that the host catalog may have moved without this page
   * asking: a settings document edit (registering a source, editing a
   * composition file outside the browser) or a carrier reconnect. Returns a
   * disposer.
   */
  subscribeSignals: (listener: () => void) => () => void;
}
type CapabilitySectionProps = CapabilitySectionInjected;
type CapabilityKey = 'syncSkills' | 'syncHelp' | 'syncTargets' | 'syncAll' | 'syncCounts' | 'syncSkipped' | 'syncConfirm' | 'syncPreview' | 'syncComplete' | 'syncSaveFirst' | 'editPreset' | 'modeLoadFailed' | 'skillBrowseFailed' | 'followSession' | 'currentPreset' | 'policySourceLabel' | 'waitingPreset' | 'presetSaveFailed' | 'groupCycleHint' | 'nav' | 'title' | 'desc' | 'resident' | 'on-demand' | 'disabled' | 'tool' | 'skill' | 'mandatory' | 'toolsGroup' | 'skillsGroup' | 'builtInGroup' | 'globalSkills' | 'projectSkills' | 'presetSkills' | 'emptyTools' | 'emptySkills' | 'emptyGlobalSkills' | 'emptyProjectSkills' | 'emptyPresetSkills' | 'filterByName' | 'filterHint' | 'filterNoMatch' | 'toolCount' | 'residentShort' | 'onDemandShort' | 'disabledShort' | 'cycleHint' | 'notPreviewable' | 'previewClose' | 'markdownCode' | 'markdownWrap' | 'markdownUnwrap' | 'markdownCopy' | 'markdownCopied' | 'markdownFootnotes' | 'detailNotFound' | 'cycleOverridden' | 'refreshFailed' | 'mcpToolsPending' | 'feedback' | 'retry' | 'carrierFailureHint' | 'registerCapability' | 'editMcp' | 'editSkillNamed' | 'edit' | 'save' | 'remove' | 'cancel' | 'confirmRemove' | 'confirmRemoveMcp' | 'confirmRemoveSkillLink' | 'confirmRemoveSkillDir' | 'confirmSaveAnyway' | 'saveConfirmRealDir' | 'register' | 'notEditable' | 'entryNotFound' | 'mcpServers' | 'skillDirs' | 'skillUpdates' | 'policySavePending' | 'skillNoLocations' | 'skillNoLocationsHint' | 'skillCheckAllHint' | 'skillNoMatchingLocations' | 'skillCheckUpdates' | 'skillSkippedInvalid' | 'skillSkippedHint' | 'skillLinkedDifferent' | 'skillLinkedReadOnly' | 'skillSourceUnknown' | 'skillSourceUnknownShort' | 'skillDifferentShort' | 'skillModifiedShort' | 'skillUpdateDetails' | 'skillHideDetails' | 'skillUpdateAll' | 'skillChecking' | 'skillUpdating' | 'skillInstalledRevision' | 'skillLatestRevision' | 'skillUpToDate' | 'skillLocalModified' | 'skillUpdateAvailable' | 'skillChangedFiles' | 'skillViewChanges' | 'skillUpdateOne' | 'skillCheckProgress' | 'skillCheckQueued' | 'skillUpdatingItem' | 'skillUpdateComplete' | 'skillAssociatingItem' | 'skillUnlinking' | 'skillUnlinked' | 'skillAssociated' | 'skillSourceFailed' | 'skillGitManaged' | 'skillEditSource' | 'skillUnlinkSource' | 'skillErrorDetails' | 'skillAssociating' | 'skillSourceUrl' | 'skillAssociateSource' | 'skillDirPath' | 'skillDirHint' | 'skillRoot' | 'skillRootUser' | 'skillRootProject' | 'skillRootHintUser' | 'skillRootHintProject' | 'skillProjectPath' | 'skillProjectPathHint' | 'skillRegisteredAt' | 'skillRepointed' | 'skillAdopted' | 'skillSource' | 'skillSourceHint' | 'sourceBundledHint' | 'skillFromPreset' | 'skillFromPresetHint' | 'githubImporting' | 'importing' | 'skillUnmanaged' | 'adoptSkill' | 'adoptSkillHint' | 'adoptSkillTitle' | 'sourceCustom' | 'sourceBundled' | 'serverName' | 'serverNameImmutable' | 'transport' | 'transportStdio' | 'transportHttp' | 'transportHintStdio' | 'transportHintHttp' | 'command' | 'args' | 'cwd' | 'env' | 'url' | 'headers' | 'headersHint' | 'timeout' | 'timeoutInvalid' | 'viewCatalog' | 'catalogPolicy' | 'catalogOnDemand' | 'catalogPolicyNote' | 'catalogSearchNote' | 'catalogEmpty' | 'diagnosticShadowed' | 'diagnosticUndocumented' | 'editSearchMetadata' | 'searchMetadataButton' | 'searchDescription' | 'searchMetadataNote' | 'searchMetadataSave' | 'searchMetadataRestore' | 'searchMetadataRestoreHint' | 'searchMetadataSaved' | 'summaryLimit' | 'summaryLimitUnit' | 'summaryLimitInvalid' | 'summaryLimitDisabled' | 'summaryLimitSaved' | 'projectRootLabel' | 'skillBrowseUnavailable' | 'updateAvailable' | 'updateToVersion' | 'updateDialogTitle' | 'updateVersionComparison' | 'updateNpmNote' | 'updateLocalNote' | 'updateSourceSteps' | 'updateSourceStepsHide' | 'updateSourceStepsIntro' | 'updateSourceStepsRestart' | 'installUpdate' | 'switchAndInstall' | 'updatingPlugin' | 'pluginUpdated' | 'pluginSwitched' | 'pluginNonRegistrySource' | 'pluginProfileUnavailable' | 'pluginUpdateFailed' | 'policyExport' | 'policyImport' | 'policyExportTitle' | 'policyExportHelp' | 'policyExportLoading' | 'policyExportContent' | 'policyExportSummary' | 'policyCopy' | 'policyCopyDone' | 'policyCopyFailed' | 'policyDownload' | 'policyUnavailable' | 'policyImportTitle' | 'policyImportHelp' | 'policyImportFile' | 'policyImportText' | 'policyImportPlaceholder' | 'policyFileReadFailed' | 'policyValidate' | 'policyImportConfirm' | 'policyImportPreview' | 'policyImportMergeNote' | 'policyImportDetails' | 'policyImportEmpty' | 'policyImportDone' | 'policyImporting' | 'policyErrorTooLarge' | 'policyErrorInvalidJson' | 'policyErrorInvalidShape' | 'policyErrorUnknownField' | 'policyErrorInvalidSchema' | 'policyErrorUnsupportedVersion' | 'policyErrorInvalidPluginVersion' | 'policyErrorInvalidMode' | 'policyErrorModeMismatch' | 'policyErrorInvalidId' | 'policyErrorInvalidTier' | 'policyErrorTooManyChoices' | 'policyErrorMandatory';
//#endregion
//#region src/client/index.d.ts
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** 能力菜单 tab copy. */
    'settings.capability': Record<CapabilityKey, string>;
  }
}
/** Required services (cordis fiber inject). `remote.capabilityPolicy` is NOT
 *  injected: we mount it in `apply`, so declaring it would deadlock the boot
 *  ("waiting for service"). Access it via `ctx.get('remote.capabilityPolicy')`,
 *  which resolves the mounted namespace service without the inject gate. */
declare const inject: string[];
/** Register the 能力菜单 section once `settings.section` is on the ledger. */
declare function apply(ctx: Context): void;
//#endregion
export { type CapabilityKey, type CapabilityPolicyRemote, type CapabilityRow, type CapabilitySectionInjected, type CapabilitySectionProps, type CapabilitySnapshot, apply, inject };

return module.exports;
}});
//# sourceMappingURL=client.d.ts.map