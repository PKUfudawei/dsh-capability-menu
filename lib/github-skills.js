import { randomUUID } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { assertSafeSkillTree, changedSkillFiles, checkGitHubManifest, checkLinkedSkillUpdate, checkoutGitHubSkill, gitFailureMessage, GITHUB_IMPORT_PREFIX, GITHUB_SOURCE_FILE, gitSkillTree, gitUserMessage, hasGitMetadata, isGitFailure, isGitMissing, matchSkillHistory, parseGitHubSkillUrl, readGitHubSources, runGit, skillDigest, skillDirectoryMetadata, withGitHubCheckout, } from "./github-skill-source.js";
import { checkSkillManifest, describeSkillEntry, resolveSkillDirectory } from "./skill-files.js";
/** GitHub source tracking, import, comparison, and transactional skill updates. */
export class GitHubSkillManager {
    ctx;
    config;
    sourceWrite = Promise.resolve();
    constructor(ctx, config) {
        this.ctx = ctx;
        this.config = config;
    }
    /** Import one public GitHub skill directory into the selected managed root. */
    async importSkillFromGitHub(url, projectPath) {
        const source = parseGitHubSkillUrl(url);
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, undefined, projectPath);
        const name = source.path === '.' ? source.repo : basename(source.path);
        const destination = join(skillsDir, name);
        if (await lstat(destination).then(() => true, () => false)) {
            throw new Error(`技能「${name}」已存在于 ${skillsDir}`);
        }
        const checkoutRootParent = this.config.skillsDir;
        await mkdir(checkoutRootParent, { recursive: true });
        const checkoutRoot = await mkdtemp(join(checkoutRootParent, GITHUB_IMPORT_PREFIX));
        const repoDir = join(checkoutRoot, 'repo');
        let targetStage;
        let installed = false;
        try {
            await checkoutGitHubSkill(source, repoDir);
            const sourceDir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
            const outsideRepo = relative(repoDir, sourceDir);
            if (outsideRepo === '..' || outsideRepo.startsWith(`..${sep}`) || isAbsolute(outsideRepo)) {
                throw new Error('GitHub 技能目录路径无效');
            }
            const sourceStat = await stat(sourceDir).catch(() => undefined);
            if (sourceStat?.isDirectory() !== true) {
                throw new Error(`仓库中没有该目录：${source.path}`);
            }
            const manifest = await checkGitHubManifest(repoDir, source);
            await assertSafeSkillTree(sourceDir, source.path === '.');
            await mkdir(skillsDir, { recursive: true });
            if (await lstat(destination).then(() => true, () => false)) {
                throw new Error(`技能「${name}」已存在于 ${skillsDir}`);
            }
            targetStage = await mkdtemp(join(skillsDir, GITHUB_IMPORT_PREFIX));
            const stagedSkill = join(targetStage, name);
            await cp(sourceDir, stagedSkill, {
                recursive: true,
                force: false,
                errorOnExist: true,
                filter: path => !(source.path === '.' && basename(path) === '.git'),
            });
            const copiedManifest = await checkSkillManifest(stagedSkill);
            if (!copiedManifest.ok)
                throw new Error(copiedManifest.message);
            const installedRevision = await runGit(['-C', repoDir, 'rev-parse', 'HEAD']);
            const installedTree = await gitSkillTree(repoDir, source.path);
            const installedDigest = await skillDigest(stagedSkill);
            await rename(stagedSkill, destination);
            installed = true;
            await this.saveGitHubSource(skillsDir, name, {
                url: url.trim(),
                installedRevision,
                installedTree,
                installedDigest,
                skillName: copiedManifest.name,
            });
            this.ctx.logger.info(`capability-locations: imported GitHub skill "${manifest.name}" from ${url.trim()} → ${destination}`);
            return destination;
        }
        catch (error) {
            if (installed)
                await rm(destination, { recursive: true, force: true });
            if (isGitMissing(error))
                throw new Error('导入 GitHub Skill 需要在运行 dsh 的机器上安装 git');
            if (isGitFailure(error)) {
                const detail = gitFailureMessage(error);
                throw new Error(gitUserMessage(detail));
            }
            throw error;
        }
        finally {
            if (targetStage !== undefined)
                await rm(targetStage, { recursive: true, force: true }).catch(() => undefined);
            await rm(checkoutRoot, { recursive: true, force: true }).catch(error => {
                this.ctx.logger.warn(`capability-locations: cannot clean temporary GitHub checkout ${checkoutRoot}: ${String(error)}`);
            });
        }
    }
    /** Compare an imported Skill with its tracked GitHub directory. */
    async checkSkillUpdate(name, entryDir) {
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, entryDir);
        const entry = await describeSkillEntry(skillsDir, name, entryDir === undefined ? 'user' : 'project');
        const record = (await readGitHubSources(skillsDir))[name];
        const base = { name, entryDir: skillsDir };
        if (entry?.linked && entry.valid)
            return checkLinkedSkillUpdate(entry, base);
        if (entry === undefined || record === undefined)
            return { ...base, status: 'unmanaged' };
        const common = {
            ...base,
            sourceUrl: record.url,
            installedRevision: record.installedRevision,
            gitManaged: await hasGitMetadata(entry.path),
        };
        if ((await skillDigest(entry.path)) !== record.installedDigest)
            return { ...common, status: 'modified' };
        const source = parseGitHubSkillUrl(record.url);
        return withGitHubCheckout(source, async (repoDir) => {
            const latestRevision = await runGit(['-C', repoDir, 'rev-parse', 'HEAD']);
            await checkGitHubManifest(repoDir, source);
            const latestTree = await gitSkillTree(repoDir, source.path);
            const directory = await skillDirectoryMetadata(repoDir, source, latestRevision);
            if (latestTree === record.installedTree)
                return { ...common, ...directory, latestRevision, status: 'current' };
            const sourceDir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
            const changedFiles = await changedSkillFiles(entry.path, sourceDir);
            const compareUrl = `${source.repoUrl.slice(0, -4)}/compare/${encodeURIComponent(record.installedRevision)}...${encodeURIComponent(latestRevision)}`;
            return { ...common, ...directory, latestRevision, changedFiles, compareUrl, status: 'available' };
        });
    }
    /** Validate a source against the complete local snapshot before saving it. */
    async associateGitHubSkillSource(name, url, entryDir) {
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, entryDir);
        const entry = await describeSkillEntry(skillsDir, name, entryDir === undefined ? 'user' : 'project');
        if (entry === undefined || entry.linked || !entry.valid)
            throw new Error(`Skill「${name}」不是可关联的本地目录`);
        const previous = (await readGitHubSources(skillsDir))[name];
        const installedDigest = await skillDigest(entry.path);
        if (previous && previous.installedDigest !== installedDigest)
            throw new Error(`Skill「${name}」含有本地修改，不能修改来源`);
        const source = parseGitHubSkillUrl(url);
        return withGitHubCheckout(source, async (repoDir) => {
            const sourceDir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
            await checkGitHubManifest(repoDir, source);
            await assertSafeSkillTree(sourceDir, source.path === '.');
            const latestRevision = await runGit(['-C', repoDir, 'rev-parse', 'HEAD']);
            const latestTree = await gitSkillTree(repoDir, source.path);
            const changedFiles = await changedSkillFiles(entry.path, sourceDir);
            const match = await matchSkillHistory(repoDir, source, installedDigest, latestRevision);
            const manifest = await checkGitHubManifest(repoDir, source);
            if (manifest.name !== entry.skillName)
                throw new Error(`GitHub Skill name 与已安装的「${entry.skillName}」不一致`);
            // Downloading and searching can take time. Never save a stale baseline.
            if ((await skillDigest(entry.path)) !== installedDigest)
                throw new Error(`Skill「${name}」在关联期间发生变化，请重试`);
            const gitManaged = await hasGitMetadata(entry.path);
            await this.changeGitHubSources(skillsDir, records => {
                if (JSON.stringify(records[name]) !== JSON.stringify(previous))
                    throw new Error('来源记录已变化，请重试');
                records[name] = {
                    url: url.trim(),
                    installedRevision: match.revision,
                    installedTree: match.tree,
                    installedDigest,
                    skillName: manifest.name,
                };
            });
            return {
                status: match.tree === latestTree ? 'current' : 'available',
                name,
                entryDir: skillsDir,
                sourceUrl: url.trim(),
                installedRevision: match.revision,
                latestRevision,
                gitManaged,
                ...(await skillDirectoryMetadata(repoDir, source, latestRevision)),
                ...(match.tree === latestTree
                    ? {}
                    : {
                        changedFiles,
                        compareUrl: `${source.repoUrl.slice(0, -4)}/compare/${match.revision}...${latestRevision}`,
                    }),
            };
        });
    }
    /** Forget provenance only; never remove the installed files. */
    async dissociateGitHubSkillSource(name, entryDir) {
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, entryDir);
        const entry = await describeSkillEntry(skillsDir, name, entryDir === undefined ? 'user' : 'project');
        if (!entry || entry.linked)
            throw new Error('该技能不是可管理的本地目录');
        await this.forgetGitHubSource(skillsDir, name);
        return true;
    }
    /** Validate and replace an imported Skill, keeping its old directory on failure. */
    async updateSkillFromGitHub(name, entryDir) {
        const skillsDir = await resolveSkillDirectory(this.ctx, this.config, entryDir);
        const entry = await describeSkillEntry(skillsDir, name, entryDir === undefined ? 'user' : 'project');
        const record = (await readGitHubSources(skillsDir))[name];
        if (entry === undefined || entry.linked || record === undefined)
            throw new Error(`Skill「${name}」没有可更新的 GitHub 来源`);
        if (await hasGitMetadata(entry.path))
            throw new Error('该技能由 Git 管理，请通过 Git 更新');
        if ((await skillDigest(entry.path)) !== record.installedDigest)
            throw new Error(`Skill「${name}」含有本地修改，更新已取消`);
        const source = parseGitHubSkillUrl(record.url);
        return withGitHubCheckout(source, async (repoDir) => {
            const sourceDir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
            const manifest = await checkGitHubManifest(repoDir, source);
            await assertSafeSkillTree(sourceDir, source.path === '.');
            if (manifest.name !== record.skillName)
                throw new Error(`Skill name 已从「${record.skillName}」变为「${manifest.name}」，无法自动更新`);
            const revision = await runGit(['-C', repoDir, 'rev-parse', 'HEAD']);
            const installedTree = await gitSkillTree(repoDir, source.path);
            const stage = await mkdtemp(join(skillsDir, GITHUB_IMPORT_PREFIX));
            const stagedSkill = join(stage, name);
            // Keep the previous Skill one level below the staging directory. The
            // host scans direct children of the managed root for SKILL.md, so a
            // backup placed directly there could briefly appear as another Skill.
            const backup = join(stage, 'previous');
            let backedUp = false;
            let replaced = false;
            let committed = false;
            try {
                await cp(sourceDir, stagedSkill, {
                    recursive: true,
                    force: false,
                    errorOnExist: true,
                    filter: path => !(source.path === '.' && basename(path) === '.git'),
                });
                const copied = await checkSkillManifest(stagedSkill);
                if (!copied.ok)
                    throw new Error(copied.message);
                const installedDigest = await skillDigest(stagedSkill);
                // Recheck after the download: an editor may have changed the installed
                // Skill while the clone was in progress.
                if ((await skillDigest(entry.path)) !== record.installedDigest)
                    throw new Error(`Skill「${name}」含有本地修改，更新已取消`);
                if (await hasGitMetadata(entry.path))
                    throw new Error('该技能由 Git 管理，请通过 Git 更新');
                await rename(entry.path, backup);
                backedUp = true;
                await rename(stagedSkill, entry.path);
                replaced = true;
                await this.changeGitHubSources(skillsDir, records => {
                    if (JSON.stringify(records[name]) !== JSON.stringify(record))
                        throw new Error('来源记录已变化，更新已取消，请重试');
                    records[name] = { ...record, installedRevision: revision, installedTree, installedDigest };
                });
                committed = true;
                try {
                    await rm(backup, { recursive: true, force: true });
                    backedUp = false;
                }
                catch (error) {
                    this.ctx.logger.warn(`capability-locations: cannot clean Skill update backup ${backup}: ${String(error)}`);
                }
                this.ctx.logger.info(`capability-locations: updated GitHub skill "${name}" to ${revision}`);
                return { revision };
            }
            catch (error) {
                if (!committed) {
                    if (replaced)
                        await rm(entry.path, { recursive: true, force: true });
                    if (backedUp) {
                        await rename(backup, entry.path);
                        backedUp = false;
                    }
                }
                throw error;
            }
            finally {
                if (!backedUp)
                    await rm(stage, { recursive: true, force: true }).catch(() => undefined);
            }
        });
    }
    async saveGitHubSource(skillsDir, name, record) {
        await this.changeGitHubSources(skillsDir, records => {
            records[name] = record;
        });
    }
    async forgetGitHubSource(skillsDir, name) {
        if (!Object.hasOwn(await readGitHubSources(skillsDir), name))
            return;
        await this.changeGitHubSources(skillsDir, records => {
            delete records[name];
        });
    }
    async changeGitHubSources(skillsDir, change) {
        const operation = this.sourceWrite.then(async () => {
            const records = await readGitHubSources(skillsDir);
            change(records);
            const target = join(skillsDir, GITHUB_SOURCE_FILE);
            const temporary = join(skillsDir, `.capability-menu-sources-${randomUUID()}.tmp`);
            try {
                await writeFile(temporary, JSON.stringify(records, null, 2) + '\n', { flag: 'wx' });
                await rename(temporary, target);
            }
            finally {
                await rm(temporary, { force: true }).catch(() => undefined);
            }
        });
        this.sourceWrite = operation.catch(() => undefined);
        await operation;
    }
}
//# sourceMappingURL=github-skills.js.map