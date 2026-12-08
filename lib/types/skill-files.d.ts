import type { Context } from '@deepseek-ai/cordis';
import type { LocationConfig, SkillLocation, SkillRootKind } from './location-types.ts';
/**
 * Describe `<entryDir>/<name>` as a skill entry, or `undefined` when nothing
 * there looks like one. Used both for listing the user root and for describing
 * project entries that dsh discovered on its own.
 */
export declare function describeSkillEntry(entryDir: string, name: string, root: SkillRootKind): Promise<SkillLocation | undefined>;
/** True when `dir` has the shape of a project skills root. */
export declare function isProjectSkillsDir(dir: string): boolean;
/** True when `path` exists, of any type. */
export declare function pathExists(path: string): Promise<boolean>;
/** Outcome of validating a directory's `SKILL.md` manifest. */
type SkillManifestCheck = {
    readonly ok: true;
    readonly name: string;
} | {
    readonly ok: false;
    readonly message: string;
};
/** Read `dir/SKILL.md`, or `undefined` when it is missing or unreadable. */
export declare function readSkillManifest(dir: string): Promise<string | undefined>;
/**
 * Validate the manifest in `dir` the way `@deepseek-ai/dsh-skill-filesystem`
 * will when it loads the skill root.
 *
 * The loader needs YAML frontmatter that parses to a mapping carrying a
 * kebab-case `name` and a `description`, and an invocation policy it can read
 * (`parseSkillFile` in that package); for anything else it logs a warning and
 * *silently skips* the skill. A directory that fails those checks would
 * therefore register successfully here and then never appear in a session, so
 * we run the same checks and reject loudly.
 */
export declare function checkSkillManifest(dir: string): Promise<SkillManifestCheck>;
/**
 * Which skills directory an operation targets.
 *
 * `entryDir` comes back from a listing and is taken as given, but validated —
 * a caller must not be able to aim `remove` at an arbitrary tree. Otherwise,
 * `projectPath` is a path *inside* a project and the project root is derived
 * from it exactly the way dsh derives it; with neither, the user root.
 */
export declare function resolveSkillDirectory(ctx: Context, config: LocationConfig, entryDir?: string, projectPath?: string): Promise<string>;
export {};
//# sourceMappingURL=skill-files.d.ts.map