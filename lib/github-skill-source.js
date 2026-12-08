import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { checkSkillManifest, pathExists } from "./skill-files.js";
export const GITHUB_IMPORT_PREFIX = '.capability-menu-import-';
export const GITHUB_SOURCE_FILE = '.capability-menu-sources.json';
const execFileAsync = promisify(execFile);
/** Accept a public GitHub repo root or an explicit tree URL. */
export function parseGitHubSkillUrl(input) {
    let url;
    try {
        url = new URL(input.trim());
    }
    catch {
        throw new Error('请输入有效的 GitHub 目录链接');
    }
    if (url.protocol !== 'https:' ||
        url.hostname !== 'github.com' ||
        url.port.length > 0 ||
        url.username.length > 0 ||
        url.password.length > 0 ||
        url.search.length > 0 ||
        url.hash.length > 0) {
        throw new Error('仅支持不带凭据、参数或片段的公开 GitHub HTTPS 链接');
    }
    if (url.pathname.includes('//'))
        throw new Error('GitHub 技能目录链接格式无效');
    let parts;
    try {
        parts = url.pathname
            .split('/')
            .filter(Boolean)
            .map(part => decodeURIComponent(part));
    }
    catch {
        throw new Error('GitHub 技能目录链接包含无效的 URL 编码');
    }
    const [owner, repo, tree, ref, ...pathParts] = parts;
    const repositoryRoot = parts.length === 2;
    if (owner === undefined ||
        repo === undefined ||
        (!repositoryRoot && tree !== 'tree') ||
        !/^[A-Za-z0-9_.-]+$/.test(owner) ||
        !/^[A-Za-z0-9_.-]+$/.test(repo) ||
        repo === '.' ||
        repo === '..' ||
        (!repositoryRoot &&
            (ref === undefined ||
                ref.length === 0 ||
                ref.startsWith('-') ||
                ref.includes('..') ||
                ref.includes('\\') ||
                /[\u0000-\u0020]/.test(ref)))) {
        throw new Error('链接应为含根目录 SKILL.md 的仓库地址 https://github.com/{owner}/{repo}，或目录地址 https://github.com/{owner}/{repo}/tree/{branch}/{skill-directory}');
    }
    if (!repositoryRoot &&
        pathParts.some(part => part.length === 0 ||
            part === '.' ||
            part === '..' ||
            part.includes('/') ||
            part.includes('\\') ||
            part.includes('\0'))) {
        throw new Error('GitHub 技能目录路径无效');
    }
    return {
        repoUrl: `https://github.com/${owner}/${repo}.git`,
        ...(ref !== undefined ? { ref } : {}),
        path: repositoryRoot || pathParts.length === 0 ? '.' : pathParts.join('/'),
        repo,
    };
}
export async function runGit(args, timeout = 120_000) {
    const { stdout } = await execFileAsync('git', args, {
        timeout,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
    return stdout.trim();
}
export async function readGitHubSources(skillsDir) {
    const raw = await readFile(join(skillsDir, GITHUB_SOURCE_FILE), 'utf8').catch(error => {
        if (error.code === 'ENOENT')
            return '{}';
        throw error;
    });
    const data = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data))
        throw new Error('GitHub Skill 来源记录格式无效');
    const records = Object.create(null);
    for (const [name, value] of Object.entries(data)) {
        if (typeof value !== 'object' || value === null || Array.isArray(value))
            throw new Error(`Skill「${name}」来源记录格式无效`);
        const row = value;
        if (typeof row['url'] !== 'string' ||
            typeof row['installedRevision'] !== 'string' ||
            typeof row['installedTree'] !== 'string' ||
            typeof row['installedDigest'] !== 'string' ||
            typeof row['skillName'] !== 'string')
            throw new Error(`Skill「${name}」来源记录格式无效`);
        records[name] = {
            url: row['url'],
            installedRevision: row['installedRevision'],
            installedTree: row['installedTree'],
            installedDigest: row['installedDigest'],
            skillName: row['skillName'],
        };
    }
    return records;
}
export async function gitSkillTree(repoDir, path) {
    return runGit(['-C', repoDir, 'rev-parse', path === '.' ? 'HEAD^{tree}' : `HEAD:${path}`]);
}
/** The last commit touching this skill directory, with its GitHub commit link.
 * Shallow boundaries look like changes to every path: deepen before trusting
 * them. Optional history lookup must not turn a successful content check into
 * an error, nor substitute an unrelated HEAD subject when history is limited.
 */
export async function skillDirectoryMetadata(repoDir, source, head) {
    try {
        for (const deepen of [0, 64, 256, 1024]) {
            if (deepen)
                await runGit(['-C', repoDir, 'fetch', '--deepen=' + deepen, '--filter=blob:none', 'origin']);
            const result = await runGit([
                '-C',
                repoDir,
                'log',
                '-1',
                '--format=%H%x00%s',
                head,
                '--',
                `:(literal)${source.path}`,
            ]);
            const [revision, subject] = result.split('\0');
            if (!revision)
                return {};
            const shallow = await readFile(join(repoDir, '.git', 'shallow'), 'utf8').catch(error => {
                if (error.code === 'ENOENT')
                    return '';
                throw error;
            });
            if (!shallow.split('\n').includes(revision))
                return {
                    latestCommitUrl: `${source.repoUrl.slice(0, -4)}/commit/${revision}`,
                    latestCommitRevision: revision,
                    latestCommitSubject: subject,
                };
        }
    }
    catch {
        /* Keep the content result when optional history is unavailable. */
    }
    return {};
}
/** Links are inspected read-only. Network operations run in a disposable checkout. */
export async function checkLinkedSkillUpdate(entry, base) {
    const target = await realpath(entry.path);
    let source;
    let installedTree;
    let installedRevision;
    let locallyModified = false;
    const repo = await runGit(['-C', target, 'rev-parse', '--show-toplevel']).catch(() => undefined);
    if (repo) {
        const branch = await runGit(['-C', target, 'symbolic-ref', '--short', 'HEAD']).catch(() => undefined);
        const remote = branch
            ? await runGit(['-C', target, 'config', '--get', `branch.${branch}.remote`]).catch(() => 'origin')
            : 'origin';
        const url = await runGit(['-C', target, 'config', '--get', `remote.${remote}.url`]).catch(() => undefined);
        if (url) {
            const https = url
                .replace(/^git@github\.com:/, 'https://github.com/')
                .replace(/^ssh:\/\/git@github\.com\//, 'https://github.com/')
                .replace(/\.git$/, '');
            try {
                source = parseGitHubSkillUrl(https);
            }
            catch {
                /* Unsupported remote: report unknown source. */
            }
            if (source) {
                const path = relative(repo, target).split(sep).join('/') || '.';
                const trackedBranch = branch
                    ? await runGit(['-C', target, 'config', '--get', `branch.${branch}.merge`]).catch(() => `refs/heads/${branch}`)
                    : undefined;
                source = { ...source, path, ref: trackedBranch?.replace(/^refs\/heads\//, '') };
                installedRevision = await runGit(['-C', repo, 'rev-parse', 'HEAD']);
                installedTree = await gitSkillTree(repo, path);
                locallyModified = !!(await runGit([
                    '--no-optional-locks',
                    '-C',
                    repo,
                    'status',
                    '--porcelain',
                    '--untracked-files=normal',
                    '--',
                    `:(literal)${path}`,
                ]));
            }
        }
    }
    else if (basename(dirname(target)) === 'skills') {
        // The skills installer records copied sources alongside its skills directory.
        const lockPath = join(dirname(dirname(target)), '.skill-lock.json');
        const lock = await readFile(lockPath, 'utf8')
            .then(text => JSON.parse(text))
            .catch(error => {
            if (error.code === 'ENOENT')
                return undefined;
            throw error;
        });
        const record = lock?.skills?.[basename(target)];
        if (record?.sourceType === 'github' && record.sourceUrl && record.skillPath?.endsWith('SKILL.md')) {
            try {
                const root = parseGitHubSkillUrl(record.sourceUrl.replace(/\.git$/, ''));
                const path = record.skillPath.split('/').slice(0, -1).join('/') || '.';
                // Reuse the source parser's traversal validation; do not guess a lock hash algorithm.
                const checked = parseGitHubSkillUrl(`${root.repoUrl.slice(0, -4)}/tree/main/${path === '.' ? '' : path}`);
                source = { ...checked, ref: root.ref };
            }
            catch {
                /* Unrecognized installer source stays unmanaged. */
            }
        }
    }
    if (!source)
        return { ...base, status: 'unmanaged' };
    const sourceUrl = source.repoUrl.slice(0, -4);
    return withGitHubCheckout(source, async (repoDir) => {
        await checkGitHubManifest(repoDir, source);
        const latestRevision = await runGit(['-C', repoDir, 'rev-parse', 'HEAD']);
        const latestDir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
        const changedFiles = await changedSkillFiles(target, latestDir);
        const latestTree = await gitSkillTree(repoDir, source.path);
        const status = installedTree
            ? locallyModified
                ? 'modified'
                : latestTree === installedTree
                    ? 'current'
                    : 'available'
            : changedFiles.length === 0
                ? 'current'
                : 'modified';
        const directory = await skillDirectoryMetadata(repoDir, source, latestRevision);
        return {
            ...base,
            ...directory,
            status,
            sourceUrl,
            gitManaged: true,
            installedRevision,
            latestRevision,
            changedFiles,
        };
    });
}
export async function withGitHubCheckout(source, use) {
    const checkoutRoot = await mkdtemp(join(tmpdir(), GITHUB_IMPORT_PREFIX));
    const repoDir = join(checkoutRoot, 'repo');
    try {
        await checkoutGitHubSkill(source, repoDir);
        return await use(repoDir);
    }
    catch (error) {
        if (isGitMissing(error))
            throw new Error('检查 GitHub Skill 更新需要在运行 dsh 的机器上安装 git');
        if (isGitFailure(error))
            throw new Error(gitUserMessage(gitFailureMessage(error)));
        throw error;
    }
    finally {
        await rm(checkoutRoot, { recursive: true, force: true });
    }
}
export async function hasGitMetadata(dir) {
    return lstat(join(dir, '.git')).then(() => true, error => {
        if (error.code === 'ENOENT')
            return false;
        throw error;
    });
}
async function skillFiles(dir, ignoreGit = true) {
    const result = new Map();
    async function visit(current, prefix) {
        const entries = await readdir(current, { withFileTypes: true });
        for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
            if (ignoreGit && prefix === '' && entry.name === '.git')
                continue;
            const relativePath = prefix.length === 0 ? entry.name : `${prefix}/${entry.name}`;
            const path = join(current, entry.name);
            if (entry.isDirectory())
                await visit(path, relativePath);
            else if (entry.isFile())
                result.set(relativePath, createHash('sha256')
                    .update(await readFile(path))
                    .digest('hex'));
            else
                result.set(relativePath, `unsupported:${entry.isSymbolicLink() ? 'link' : 'special'}`);
        }
    }
    await visit(dir, '');
    return result;
}
export async function skillDigest(dir, ignoreGit = true) {
    const files = await skillFiles(dir, ignoreGit);
    const hash = createHash('sha256');
    for (const [path, digest] of [...files].sort(([a], [b]) => a.localeCompare(b)))
        hash.update(path).update('\0').update(digest).update('\0');
    return hash.digest('hex');
}
export async function changedSkillFiles(installedDir, latestDir) {
    const [installed, latest] = await Promise.all([skillFiles(installedDir), skillFiles(latestDir, true)]);
    return [...new Set([...installed.keys(), ...latest.keys()])]
        .filter(path => installed.get(path) !== latest.get(path))
        .sort();
}
/** Reject links and special files so an imported tree cannot escape its folder. */
export async function assertSafeSkillTree(dir, repositoryRoot = false) {
    const root = await lstat(dir);
    if (!root.isDirectory())
        throw new Error('GitHub 中指定的技能目录必须是普通目录');
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (repositoryRoot && entry.name === '.git')
            continue;
        const path = join(dir, entry.name);
        if (entry.isSymbolicLink())
            throw new Error(`技能目录不接受符号链接：${entry.name}`);
        if (entry.isDirectory())
            await assertSafeSkillTree(path);
        else if (!entry.isFile())
            throw new Error(`技能目录包含不支持的文件类型：${entry.name}`);
    }
}
export function isGitMissing(error) {
    return (error !== null &&
        typeof error === 'object' &&
        'path' in error &&
        error.path === 'git' &&
        'code' in error &&
        error.code === 'ENOENT');
}
export function isGitFailure(error) {
    return (error !== null &&
        typeof error === 'object' &&
        'stderr' in error &&
        'cmd' in error &&
        String(error.cmd).includes('git'));
}
export function gitFailureMessage(error) {
    if (error !== null && typeof error === 'object') {
        const stderr = 'stderr' in error ? String(error.stderr ?? '').trim() : '';
        const message = 'message' in error ? String(error.message ?? '').trim() : '';
        if (stderr.length > 0)
            return stderr;
        if (message.length > 0)
            return message;
    }
    return String(error);
}
/** Keep diagnostics available without making raw git stderr the main message. */
export function gitUserMessage(detail) {
    const summary = /timed out|timeout|SIGTERM/i.test(detail)
        ? 'GitHub 操作超时，请稍后重试'
        : /Could not resolve|Failed to connect|unable to access/i.test(detail)
            ? '无法连接 GitHub，请检查网络后重试'
            : /Remote branch|not a valid object|unknown revision/i.test(detail)
                ? '找不到指定分支或版本，请检查来源链接'
                : /not found|Authentication|password|Username|Permission denied/i.test(detail)
                    ? '仓库不存在或当前无法访问；仅支持公开 GitHub 仓库'
                    : 'GitHub 操作失败，请检查来源链接后重试';
    return `${summary}\n\n[details]\n${detail}`;
}
export async function checkGitHubManifest(repoDir, source) {
    const dir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
    const manifest = await checkSkillManifest(dir);
    if (manifest.ok)
        return manifest;
    if (!(await pathExists(join(dir, 'SKILL.md')))) {
        // Query the Git tree rather than sparse working files. Never auto-select a Skill.
        const paths = (await runGit(['-C', repoDir, 'ls-tree', '-r', '--name-only', '-z', 'HEAD']))
            .split('\0')
            .filter(path => path === 'SKILL.md' || path.endsWith('/SKILL.md'));
        const ref = source.ref ?? (await runGit(['-C', repoDir, 'symbolic-ref', '--short', 'HEAD']));
        const candidates = paths.slice(0, 20).map(path => {
            const directory = path === 'SKILL.md' ? '' : path.slice(0, -9);
            return `${directory || '.'}: ${source.repoUrl.slice(0, -4)}/tree/${encodeURIComponent(ref)}${directory ? '/' + directory.split('/').map(encodeURIComponent).join('/') : ''}`;
        });
        throw new Error(`所选目录「${source.path}」没有 SKILL.md。请使用包含 SKILL.md 的技能子目录链接。${candidates.length ? '\n可用技能目录：\n' + candidates.join('\n') : '\n仓库中未找到可用技能。'}`);
    }
    throw new Error(manifest.message.replaceAll(dir, source.path));
}
/** Search only on explicit association, with a shared deadline and distinct-tree budget. */
export async function matchSkillHistory(repoDir, source, digest, tip) {
    const deadline = Date.now() + 60_000;
    const limitMessage = '历史搜索达到限制，尚未找到匹配版本；本地内容未被修改，请稍后重试或使用更接近安装版本的分支';
    const git = async (args) => {
        const remaining = deadline - Date.now();
        if (remaining <= 0)
            throw new Error(limitMessage);
        try {
            return await runGit(['--literal-pathspecs', '-C', repoDir, ...args], remaining);
        }
        catch (error) {
            if (Date.now() >= deadline || error.killed)
                throw new Error(limitMessage);
            throw error;
        }
    };
    const seen = new Set();
    const visited = new Set();
    const dir = source.path === '.' ? repoDir : resolve(repoDir, ...source.path.split('/'));
    for (let depth = 0; depth <= 8192; depth = depth === 0 ? 64 : depth * 2) {
        if (depth)
            await git(['fetch', '--deepen=' + depth, '--filter=blob:none', 'origin']);
        const revisions = [
            tip,
            ...(await git(['log', '--full-history', '--format=%H', '-n', '1001', tip, '--', source.path]))
                .split('\n')
                .filter(Boolean),
        ];
        for (const revision of revisions) {
            if (visited.has(revision))
                continue;
            visited.add(revision);
            // A deletion has no tree at this path. ls-tree represents it as an empty result.
            const tree = source.path === '.'
                ? await git(['rev-parse', `${revision}^{tree}`])
                : (await git(['ls-tree', revision, '--', source.path])).split(/\s+/)[2];
            if (!tree || seen.has(tree))
                continue;
            if (seen.size >= 200)
                throw new Error(limitMessage);
            seen.add(tree);
            await git(['checkout', '--detach', '--force', revision]);
            await assertSafeSkillTree(dir, source.path === '.');
            const matches = (await skillDigest(dir)) === digest;
            if (Date.now() >= deadline)
                throw new Error(limitMessage);
            if (matches)
                return { revision, tree };
        }
        if (revisions.length >= 1002)
            throw new Error(limitMessage);
        if ((await git(['rev-parse', '--is-shallow-repository'])) === 'false') {
            throw new Error('本地技能与该来源的历史版本内容不同，不能安全关联；请检查来源或本地修改');
        }
    }
    throw new Error(limitMessage);
}
/** Populate a checkout; callers own its staging directory and cleanup policy. */
export async function checkoutGitHubSkill(source, repoDir) {
    await runGit([
        '-c',
        'credential.helper=',
        '-c',
        'credential.interactive=never',
        'clone',
        '--depth=1',
        '--filter=blob:none',
        '--sparse',
        '--single-branch',
        ...(source.ref !== undefined ? [`--branch=${source.ref}`] : []),
        '--',
        source.repoUrl,
        repoDir,
    ]);
    await runGit([
        '-C',
        repoDir,
        'sparse-checkout',
        ...(source.path === '.' ? ['disable'] : ['set', '--cone', '--', source.path]),
    ]);
}
//# sourceMappingURL=github-skill-source.js.map