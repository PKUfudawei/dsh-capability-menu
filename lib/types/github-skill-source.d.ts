import type { GitHubSkillRecord, SkillLocation, SkillUpdateStatus } from './location-types.ts';
export declare const GITHUB_IMPORT_PREFIX = ".capability-menu-import-";
export declare const GITHUB_SOURCE_FILE = ".capability-menu-sources.json";
interface GitHubSkillSource {
    readonly repoUrl: string;
    /** Omitted when the repository URL should use GitHub's default branch. */
    readonly ref?: string;
    /** `.` means the repository root itself is the Skill directory. */
    readonly path: string;
    /** Used as the managed folder name when importing the repository root. */
    readonly repo: string;
}
/** Accept a public GitHub repo root or an explicit tree URL. */
export declare function parseGitHubSkillUrl(input: string): GitHubSkillSource;
export declare function runGit(args: string[], timeout?: number): Promise<string>;
export declare function readGitHubSources(skillsDir: string): Promise<Record<string, GitHubSkillRecord>>;
export declare function gitSkillTree(repoDir: string, path: string): Promise<string>;
/** The last commit touching this skill directory, with its GitHub commit link.
 * Shallow boundaries look like changes to every path: deepen before trusting
 * them. Optional history lookup must not turn a successful content check into
 * an error, nor substitute an unrelated HEAD subject when history is limited.
 */
export declare function skillDirectoryMetadata(repoDir: string, source: GitHubSkillSource, head: string): Promise<Pick<SkillUpdateStatus, 'latestCommitUrl' | 'latestCommitRevision' | 'latestCommitSubject'>>;
/** Links are inspected read-only. Network operations run in a disposable checkout. */
export declare function checkLinkedSkillUpdate(entry: SkillLocation, base: {
    name: string;
    entryDir: string;
}): Promise<SkillUpdateStatus>;
export declare function withGitHubCheckout<T>(source: GitHubSkillSource, use: (repoDir: string) => Promise<T>): Promise<T>;
export declare function hasGitMetadata(dir: string): Promise<boolean>;
export declare function skillDigest(dir: string, ignoreGit?: boolean): Promise<string>;
export declare function changedSkillFiles(installedDir: string, latestDir: string): Promise<string[]>;
/** Reject links and special files so an imported tree cannot escape its folder. */
export declare function assertSafeSkillTree(dir: string, repositoryRoot?: boolean): Promise<void>;
export declare function isGitMissing(error: unknown): boolean;
export declare function isGitFailure(error: unknown): boolean;
export declare function gitFailureMessage(error: unknown): string;
/** Keep diagnostics available without making raw git stderr the main message. */
export declare function gitUserMessage(detail: string): string;
export declare function checkGitHubManifest(repoDir: string, source: GitHubSkillSource): Promise<{
    readonly ok: true;
    readonly name: string;
}>;
/** Search only on explicit association, with a shared deadline and distinct-tree budget. */
export declare function matchSkillHistory(repoDir: string, source: GitHubSkillSource, digest: string, tip: string): Promise<{
    revision: string;
    tree: string;
}>;
/** Populate a checkout; callers own its staging directory and cleanup policy. */
export declare function checkoutGitHubSkill(source: GitHubSkillSource, repoDir: string): Promise<void>;
export {};
//# sourceMappingURL=github-skill-source.d.ts.map