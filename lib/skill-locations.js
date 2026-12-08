import { lstat, mkdir, readdir, realpath, rm, stat, symlink } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import { GITHUB_IMPORT_PREFIX } from "./github-skill-source.js";
import { checkSkillManifest, describeSkillEntry, readSkillManifest, resolveSkillDirectory } from "./skill-files.js";
/** Local skill entries and links; source tracking is delegated to the GitHub manager. */
export class SkillLocationStore {
    ctx;
    config;
    forgetGitHubSource;
    constructor(ctx, config, forgetGitHubSource) {
        this.ctx = ctx;
        this.config = config;
        this.forgetGitHubSource = forgetGitHubSource;
    }
    // --- Skill directories -------------------------------------------------
    //
    // Two root shapes are managed: the default user root (`~/.dsh/skills`, or
    // `$DSH_HOME/skills`) and a project's own `<projectRoot>/.dsh/skills`. dsh also
    // scans `~/.agents/skills` and `<projectRoot>/.agents/skills`; entries there
    // are listed and editable when a project's root produced them, but a
    // registration always writes the `.dsh` root.
    /** Every entry under the default (user) skill root. */
    async listSkills() {
        let names = [];
        try {
            names = await readdir(this.config.skillsDir);
        }
        catch (error) {
            this.ctx.logger.warn(`capability-locations: cannot read ${this.config.skillsDir}: ${String(error)}`);
            return [];
        }
        const rows = [];
        for (const name of names) {
            if (name.startsWith(GITHUB_IMPORT_PREFIX))
                continue;
            const row = await describeSkillEntry(this.config.skillsDir, name, 'user');
            if (row !== undefined)
                rows.push(row);
        }
        return rows.sort((a, b) => a.name.localeCompare(b.name));
    }
    /**
     * Register a skill directory by symlinking it into a managed root — the user
     * root by default, or a project's `.dsh/skills` when `projectPath` is given.
     * Returns the entry path actually written, so the caller can report where the
     * skill landed instead of leaving the operator to guess.
     */
    async addSkill(dir, projectPath) {
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, undefined, projectPath);
        if (!isAbsolute(dir))
            throw new Error('skill 目录必须是绝对路径');
        const target = await realpath(dir).catch(() => undefined);
        if (target === undefined)
            throw new Error(`skill 目录不存在：${dir}`);
        const info = await stat(target);
        if (!info.isDirectory())
            throw new Error(`不是目录：${dir}`);
        const manifest = await checkSkillManifest(target);
        if (!manifest.ok)
            throw new Error(manifest.message);
        const name = basename(target);
        if (name.length === 0)
            throw new Error(`无法从路径推导技能名：${dir}`);
        const link = join(skillsDir, name);
        const existing = await lstat(link).catch(() => undefined);
        if (existing !== undefined) {
            throw new Error(skillsDir === this.config.skillsDir ? `技能「${name}」已存在` : `技能「${name}」已存在于该项目的 ${skillsDir}`);
        }
        await mkdir(skillsDir, { recursive: true });
        await this.forgetGitHubSource(skillsDir, name);
        await symlink(target, link, 'dir');
        this.ctx.logger.info(`capability-locations: linked skill "${name}" → ${target} (root ${skillsDir})`);
        return link;
    }
    /**
     * Unregister a skill entry. Only removes a symlink or a directory that
     * actually carries a `SKILL.md` — never an arbitrary file.
     */
    async removeSkill(name, entryDir) {
        if (name.includes('/') || name.includes('..') || name.length === 0) {
            throw new Error(`无效的技能名：${name}`);
        }
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, entryDir);
        const path = join(skillsDir, name);
        const info = await lstat(path).catch(() => undefined);
        if (info === undefined)
            return false;
        if (info.isSymbolicLink()) {
            await rm(path);
            await this.forgetGitHubSource(skillsDir, name);
            this.ctx.logger.info(`capability-locations: unlinked skill "${name}" (root ${skillsDir})`);
            return true;
        }
        if (info.isDirectory() && (await readSkillManifest(path)) !== undefined) {
            await rm(path, { recursive: true });
            await this.forgetGitHubSource(skillsDir, name);
            this.ctx.logger.info(`capability-locations: removed skill directory "${name}" (root ${skillsDir})`);
            return true;
        }
        throw new Error(`「${name}」不是可移除的技能目录`);
    }
    /**
     * Repoint a registered skill at a different directory: unlink the old entry
     * and link the new one under the same name. The name is the skill's identity
     * in `ctx.skills`, so a rename is a remove + add, not an update.
     */
    async updateSkill(name, dir, entryDir) {
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, entryDir);
        const existing = await describeSkillEntry(skillsDir, name, entryDir === undefined ? 'user' : 'project');
        if (existing === undefined)
            return false;
        if (!isAbsolute(dir))
            throw new Error('skill 目录必须是绝对路径');
        const target = await realpath(dir).catch(() => undefined);
        if (target === undefined)
            throw new Error(`skill 目录不存在：${dir}`);
        if (!(await stat(target)).isDirectory())
            throw new Error(`不是目录：${dir}`);
        const manifest = await checkSkillManifest(target);
        if (!manifest.ok)
            throw new Error(manifest.message);
        // Resolve the current target so re-submitting the same path is a no-op
        // rather than an unlink/relink that briefly removes the skill.
        const current = await realpath(existing.path).catch(() => undefined);
        if (current === target)
            return false;
        await this.removeSkill(name, entryDir);
        await symlink(target, join(skillsDir, name), 'dir');
        this.ctx.logger.info(`capability-locations: repointed skill "${name}" → ${target} (root ${skillsDir})`);
        return true;
    }
}
//# sourceMappingURL=skill-locations.js.map