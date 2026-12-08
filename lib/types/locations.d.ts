import type { Context } from '@deepseek-ai/cordis';
import type { LocationConfig, McpInput, McpLocation, McpUpdateInput, SkillLocation, SkillUpdateStatus } from './location-types.ts';
export type { LocationConfig, McpInput, McpLocation, McpUpdateInput, SkillLocation, SkillRootKind, SkillUpdateStatus, } from './location-types.ts';
export { MCP_CLIENT_PLUGIN } from './mcp-locations.ts';
export { describeSkillEntry, isProjectSkillsDir } from './skill-files.ts';
export declare function defaultLocationConfig(): LocationConfig;
/** Default skill root: the user root `skill-filesystem` scans with no config. */
export declare function defaultSkillsDir(): string;
/** Public location API; each store owns one persistence mechanism. */
export declare class LocationRegistry {
    private readonly mcp;
    private readonly skills;
    private readonly github;
    constructor(ctx: Context, config: LocationConfig);
    listMcp(): Promise<McpLocation[]>;
    addMcp(input: McpInput): Promise<string>;
    removeMcp(id: string): Promise<boolean>;
    updateMcp(id: string, input: McpUpdateInput): Promise<boolean>;
    listSkills(): Promise<SkillLocation[]>;
    addSkill(dir: string, projectPath?: string): Promise<string>;
    removeSkill(name: string, entryDir?: string): Promise<boolean>;
    updateSkill(name: string, dir: string, entryDir?: string): Promise<boolean>;
    importSkillFromGitHub(url: string, projectPath?: string): Promise<string>;
    checkSkillUpdate(name: string, entryDir?: string): Promise<SkillUpdateStatus>;
    associateGitHubSkillSource(name: string, url: string, entryDir?: string): Promise<SkillUpdateStatus>;
    dissociateGitHubSkillSource(name: string, entryDir?: string): Promise<boolean>;
    updateSkillFromGitHub(name: string, entryDir?: string): Promise<{
        revision: string;
    }>;
}
//# sourceMappingURL=locations.d.ts.map