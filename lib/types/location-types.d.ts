export interface GitHubSkillRecord {
    readonly url: string;
    readonly installedRevision: string;
    readonly installedTree: string;
    readonly installedDigest: string;
    readonly skillName: string;
}
export interface SkillUpdateStatus {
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
export interface LocationConfig {
    /** Patch file holding the MCP rows. Defaults to the home-level layer. */
    readonly patchFile: string;
    /** Skill root that `skill-filesystem` discovers by default. */
    readonly skillsDir: string;
}
/** One MCP server, as declared in the patch file. */
export interface McpLocation {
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
export type SkillRootKind = 'user' | 'project';
/** One skill entry under a managed skill root. */
export interface SkillLocation {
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
export type McpUpdateInput = Omit<McpInput, 'serverName'>;
/** Input for registering a new MCP server. */
export interface McpInput {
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
//# sourceMappingURL=location-types.d.ts.map