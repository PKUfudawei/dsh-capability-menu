/**
 * Resident / On-demand / Disabled capability projection policy for the DeepSeek
 * Harness.
 *
 * @module @daweifu/capability-menu (policy plugin)
 */
import { type CapabilityClass, type CapabilitySetConfig, type CompiledCapabilityRules } from './policy-rules.ts';
export { classify, compileSet, compileGlob, parseRule, DEFAULT_META_TOOLS } from './policy-rules.ts';
export type { CapabilityClass, CapabilitySetConfig, CompiledCapabilityRules, PolicyRule, MatchTarget, } from './policy-rules.ts';
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { PromptAssembly, PromptPresentation } from '@deepseek-ai/dsh-system-prompt';
import { type PolicyContext, type PolicyOverrides } from './preset-policy.ts';
import { type CapabilityKind } from './registry.ts';
import { type McpInput, type McpLocation, type McpUpdateInput, type SkillLocation, type SkillUpdateStatus } from './locations.ts';
/** Resident / On-demand / Disabled projection policy configuration. */
export interface Config {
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
export declare const Config: z<Config>;
/**
 * One capability's classification, as surfaced to a management UI.
 * `class` is the machine-facing value; `classLabel` is a human-friendly
 * display that ties the residency strategy to the model-facing relationship.
 */
export interface CapabilityClassification {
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
export interface CapabilityPolicyService {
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
    listLocations(): Promise<McpLocation[]>;
    /** Declare a new MCP server. Rejects a duplicate `serverName`. */
    addLocation(input: McpInput): Promise<string>;
    /** Remove a declared MCP server. */
    removeLocation(id: string): Promise<boolean>;
    /** Replace a declared server's connection config (`serverName` is immutable). */
    updateLocation(id: string, input: McpUpdateInput): Promise<boolean>;
    /** Skill entries under the user root, plus project entries the skill index knows about. */
    listSkillLocations(): Promise<SkillLocation[]>;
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
    checkSkillUpdate(name: string, entryDir?: string): Promise<SkillUpdateStatus>;
    associateGitHubSkillSource(name: string, url: string, entryDir?: string): Promise<SkillUpdateStatus>;
    updateSkillFromGitHub(name: string, entryDir?: string): Promise<{
        revision: string;
    }>;
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        capabilityPolicy: CapabilityPolicyService;
    }
}
/**
 * Keep Resident tools and their matching web guidance in one assembly.
 *
 * Tool projection is best-effort by necessity. DSH 0.2.2-rc.1 detached tool
 * declarations from this waterfall: the host now merges them after it, so the
 * assembly a listener receives carries no `tools` field. Reading it
 * unconditionally threw `Cannot read properties of undefined (reading
 * 'filter')`, which aborted the whole assembly and failed every request before
 * it reached the model.
 *
 * DSH 0.2.2 tool visibility is projected at `tools.resolve()` instead; this
 * helper retains the older host's assembly projection and the section filter.
 */
export declare function projectAssemblyTools<T extends PromptPresentation & {
    tools?: PromptAssembly['tools'];
}>(assembly: T, service: CapabilityPolicyService): T;
/** Build the policy plugin. */
export declare const name = "capability-menu-policy";
export declare const inject: string[];
export declare function apply(ctx: Context, config?: Config): Promise<void>;
//# sourceMappingURL=policy.d.ts.map