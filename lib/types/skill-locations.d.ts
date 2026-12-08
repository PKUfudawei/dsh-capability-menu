import type { Context } from '@deepseek-ai/cordis';
import type { LocationConfig, SkillLocation } from './location-types.ts';
/** Local skill entries and links; source tracking is delegated to the GitHub manager. */
export declare class SkillLocationStore {
    private readonly ctx;
    private readonly config;
    private readonly forgetGitHubSource;
    constructor(ctx: Context, config: LocationConfig, forgetGitHubSource: (skillsDir: string, name: string) => Promise<void>);
    /** Every entry under the default (user) skill root. */
    listSkills(): Promise<SkillLocation[]>;
    /**
     * Register a skill directory by symlinking it into a managed root — the user
     * root by default, or a project's `.dsh/skills` when `projectPath` is given.
     * Returns the entry path actually written, so the caller can report where the
     * skill landed instead of leaving the operator to guess.
     */
    addSkill(dir: string, projectPath?: string): Promise<string>;
    /**
     * Unregister a skill entry. Only removes a symlink or a directory that
     * actually carries a `SKILL.md` — never an arbitrary file.
     */
    removeSkill(name: string, entryDir?: string): Promise<boolean>;
    /**
     * Repoint a registered skill at a different directory: unlink the old entry
     * and link the new one under the same name. The name is the skill's identity
     * in `ctx.skills`, so a rename is a remove + add, not an update.
     */
    updateSkill(name: string, dir: string, entryDir?: string): Promise<boolean>;
}
//# sourceMappingURL=skill-locations.d.ts.map