import type { Context } from '@deepseek-ai/cordis'
import yaml from 'js-yaml'
import { access, lstat, readFile, realpath, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import type { LocationConfig, SkillLocation, SkillRootKind } from './location-types.ts'

/**
 * Describe `<entryDir>/<name>` as a skill entry, or `undefined` when nothing
 * there looks like one. Used both for listing the user root and for describing
 * project entries that dsh discovered on its own.
 */
export async function describeSkillEntry(
  entryDir: string,
  name: string,
  root: SkillRootKind,
): Promise<SkillLocation | undefined> {
  if (name.length === 0 || name.includes('/') || name.includes('..')) return undefined
  const path = join(entryDir, name)
  const info = await lstat(path).catch(() => undefined)
  if (info === undefined) return undefined
  // A skill entry is either a directory or a link to one.
  if (!(info.isDirectory() || info.isSymbolicLink())) return undefined
  const target = await realpath(path).catch(() => undefined)
  if (target === undefined) return undefined
  if ((await stat(target).catch(() => undefined))?.isDirectory() !== true) return undefined
  const manifest = await checkSkillManifest(target)
  return {
    name,
    ...(manifest.ok ? { skillName: manifest.name } : {}),
    path,
    linked: info.isSymbolicLink(),
    valid: manifest.ok,
    root,
    entryDir,
    target,
  }
}

/** True when `dir` has the shape of a project skills root. */
export function isProjectSkillsDir(dir: string): boolean {
  const owner = basename(dirname(dir))
  return basename(dir) === 'skills' && (owner === '.dsh' || owner === '.agents')
}

/** True when `path` exists, of any type. */
export async function pathExists(path: string): Promise<boolean> {
  return await access(path).then(
    () => true,
    () => false,
  )
}

/**
 * The project root dsh derives from a working directory: the nearest ancestor
 * carrying `.git`, falling back to the starting directory when there is none.
 *
 * Mirrors `findProjectRoot` in `@deepseek-ai/dsh-skill-filesystem`, which looks
 * for project skills under `<projectRoot>/.dsh/skills` and
 * `<projectRoot>/.agents/skills`. A directory placed anywhere else is never
 * scanned, so this walk has to agree with dsh's exactly — otherwise we would
 * write entries that nothing ever loads, which is the silent failure this whole
 * code path exists to avoid.
 */
async function findProjectRoot(start: string): Promise<string> {
  let current = start
  for (;;) {
    if (await pathExists(join(current, '.git'))) return current
    const parent = dirname(current)
    if (parent === current) return start
    current = parent
  }
}

/**
 * Guard for a skills directory a caller handed back to us. It must be a
 * canonical `<projectRoot>/.dsh/skills` (or `.agents/skills`) whose project root
 * carries `.git` — precisely the condition under which dsh scans it — so
 * update/remove can never be aimed at a tree dsh does not read.
 */
async function assertSkillsDir(dir: string): Promise<void> {
  if (!isProjectSkillsDir(dir)) {
    throw new Error(`不是可管理的技能目录（应为 <项目>/.dsh/skills 或 <项目>/.agents/skills）：${dir}`)
  }
  const projectRoot = dirname(dirname(dir))
  if (!(await pathExists(join(projectRoot, '.git')))) {
    throw new Error(`项目根下没有 .git，dsh 不会扫描该目录：${projectRoot}`)
  }
}

/**
 * Skill-name grammar enforced by `@deepseek-ai/dsh-skill` (`isSkillName`):
 * lowercase alphanumerics in kebab-case.
 */
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Outcome of validating a directory's `SKILL.md` manifest. */
type SkillManifestCheck =
  { readonly ok: true; readonly name: string } | { readonly ok: false; readonly message: string }

/**
 * Invocation keys the loader reads. Both are optional; a value that cannot be
 * read as a boolean makes `parseInvocationPolicy` throw and drops the skill.
 */
const INVOCATION_KEYS = ['disable-model-invocation', 'user-invocable'] as const

/** Read `dir/SKILL.md`, or `undefined` when it is missing or unreadable. */
export async function readSkillManifest(dir: string): Promise<string | undefined> {
  return await readFile(join(dir, 'SKILL.md'), 'utf8').catch(() => undefined)
}

/** The failing side of {@link SkillManifestCheck}. */
function manifestProblem(message: string): SkillManifestCheck {
  return { ok: false, message }
}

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
export async function checkSkillManifest(dir: string): Promise<SkillManifestCheck> {
  const raw = await readSkillManifest(dir)
  if (raw === undefined) return manifestProblem(`目录中没有 SKILL.md：${dir}`)
  const front = parseFrontmatter(raw)
  if (front === 'no-frontmatter') {
    return manifestProblem(`SKILL.md 缺少 YAML frontmatter（首行需为 --- 并以 --- 闭合）：${dir}`)
  }
  if (front === 'bad-yaml') {
    return manifestProblem(`SKILL.md 的 frontmatter 不是合法的 YAML 对象：${dir}`)
  }
  const { name, description } = front
  if (typeof name !== 'string' || typeof description !== 'string') {
    return manifestProblem(`SKILL.md 的 frontmatter 需要字符串 name 和 description：${dir}`)
  }
  if (!SKILL_NAME_RE.test(name)) {
    return manifestProblem(`SKILL.md 的 name「${name}」不是合法技能名（仅小写字母、数字与连字符，如 my-skill）：${dir}`)
  }
  const problem = checkInvocation(front, dir)
  if (problem !== undefined) return manifestProblem(problem)
  return { ok: true, name }
}

/**
 * Validate the invocation fields. A skill without them is fine — the loader
 * defaults to model- and user-invocable — but one it cannot parse is dropped,
 * so a non-boolean value is rejected here. Returns the problem, or undefined
 * when the fields are all readable.
 */
function checkInvocation(front: Record<string, unknown>, dir: string): string | undefined {
  for (const key of INVOCATION_KEYS) {
    if (Object.hasOwn(front, key) && !isFrontmatterBoolean(front[key])) {
      return `SKILL.md 的 frontmatter 字段「${key}」必须是布尔值：${dir}`
    }
  }
  return undefined
}

/**
 * Whether the loader would read `value` as a boolean: a boolean, the numbers
 * 1/0, or an on/off word in any case. Mirrors `frontmatterBoolean` in
 * `@deepseek-ai/dsh-skill-filesystem`, so a manifest it accepts is not
 * rejected here.
 */
function isFrontmatterBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return true
  if (value === 1 || value === 0 || value === '1' || value === '0') return true
  if (typeof value !== 'string') return false
  return ['true', 'false', 'yes', 'no', 'on', 'off'].includes(value.toLowerCase())
}

/**
 * Split the `---`-delimited YAML frontmatter off a markdown document, mirroring
 * the loader's parser: the opening `---` must be the first line and a closing
 * `---` must exist on a line of its own.
 */
function parseFrontmatter(raw: string): Record<string, unknown> | 'no-frontmatter' | 'bad-yaml' {
  const firstLineEnd = raw.indexOf('\n')
  if (firstLineEnd < 0) return 'no-frontmatter'
  if (raw.slice(0, firstLineEnd).replace(/\r$/, '') !== '---') return 'no-frontmatter'
  let closing = -1
  let lineStart = firstLineEnd + 1
  while (lineStart <= raw.length) {
    const nextNewline = raw.indexOf('\n', lineStart)
    const lineEnd = nextNewline < 0 ? raw.length : nextNewline
    if (raw.slice(lineStart, lineEnd).replace(/\r$/, '') === '---') {
      closing = lineStart
      break
    }
    if (nextNewline < 0) break
    lineStart = nextNewline + 1
  }
  if (closing < 0) return 'no-frontmatter'
  let parsed: unknown
  try {
    parsed = yaml.load(raw.slice(firstLineEnd + 1, closing))
  } catch {
    return 'bad-yaml'
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return 'bad-yaml'
  return parsed as Record<string, unknown>
}

/**
 * Which skills directory an operation targets.
 *
 * `entryDir` comes back from a listing and is taken as given, but validated —
 * a caller must not be able to aim `remove` at an arbitrary tree. Otherwise,
 * `projectPath` is a path *inside* a project and the project root is derived
 * from it exactly the way dsh derives it; with neither, the user root.
 */
export async function resolveSkillDirectory(
  ctx: Context,
  config: LocationConfig,
  entryDir?: string,
  projectPath?: string,
): Promise<string> {
  if (entryDir !== undefined && entryDir.length > 0) {
    const dir = resolve(entryDir)
    if (dir !== resolve(config.skillsDir)) await assertSkillsDir(dir)
    return dir
  }
  const asked = projectPath?.trim() ?? ''
  if (asked.length === 0) return config.skillsDir
  if (!isAbsolute(asked)) throw new Error('项目路径必须是绝对路径')
  const start = await realpath(asked).catch(() => undefined)
  if (start === undefined) throw new Error(`项目路径不存在：${asked}`)
  const projectRoot = await findProjectRoot(start)
  ctx.logger.info(`capability-locations: project path "${asked}" resolves to project root "${projectRoot}"`)
  return join(projectRoot, '.dsh/skills')
}
