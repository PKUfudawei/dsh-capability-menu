import type { Context } from '@deepseek-ai/cordis';
import type { LocationConfig, SkillUpdateStatus } from './location-types.ts';
/** GitHub source tracking, import, comparison, and transactional skill updates. */
export declare class GitHubSkillManager {
    private readonly ctx;
    private readonly config;
    private sourceWrite;
    constructor(ctx: Context, config: LocationConfig);
    /** Import one public GitHub skill directory into the selected managed root. */
    importSkillFromGitHub(url: string, projectPath?: string): Promise<string>;
    /** Compare an imported Skill with its tracked GitHub directory. */
    checkSkillUpdate(name: string, entryDir?: string): Promise<SkillUpdateStatus>;
    /** Validate a source against the complete local snapshot before saving it. */
    associateGitHubSkillSource(name: string, url: string, entryDir?: string): Promise<SkillUpdateStatus>;
    /** Forget provenance only; never remove the installed files. */
    dissociateGitHubSkillSource(name: string, entryDir?: string): Promise<boolean>;
    /** Validate and replace an imported Skill, keeping its old directory on failure. */
    updateSkillFromGitHub(name: string, entryDir?: string): Promise<{
        revision: string;
    }>;
    private saveGitHubSource;
    forgetGitHubSource(skillsDir: string, name: string): Promise<void>;
    private changeGitHubSources;
}
//# sourceMappingURL=github-skills.d.ts.map