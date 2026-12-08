import type { Context } from '@deepseek-ai/cordis'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { GitHubSkillManager } from './github-skills.ts'
import type {
  LocationConfig,
  McpInput,
  McpLocation,
  McpUpdateInput,
  SkillLocation,
  SkillUpdateStatus,
} from './location-types.ts'
import { McpLocationStore } from './mcp-locations.ts'
import { defaultPatchFile } from './patch-file.ts'
import { SkillLocationStore } from './skill-locations.ts'
export type {
  LocationConfig,
  McpInput,
  McpLocation,
  McpUpdateInput,
  SkillLocation,
  SkillRootKind,
  SkillUpdateStatus,
} from './location-types.ts'
export { MCP_CLIENT_PLUGIN } from './mcp-locations.ts'
export { describeSkillEntry, isProjectSkillsDir } from './skill-files.ts'

export function defaultLocationConfig(): LocationConfig {
  return {
    patchFile: defaultPatchFile(),
    skillsDir: defaultSkillsDir(),
  }
}

/** Default skill root: the user root `skill-filesystem` scans with no config. */
export function defaultSkillsDir(): string {
  const home = process.env['DSH_HOME']
  if (home !== undefined && home.length > 0) return join(home, 'skills')
  return join(homedir(), '.dsh', 'skills')
}

/** Public location API; each store owns one persistence mechanism. */
export class LocationRegistry {
  private readonly mcp: McpLocationStore
  private readonly skills: SkillLocationStore
  private readonly github: GitHubSkillManager

  constructor(ctx: Context, config: LocationConfig) {
    this.mcp = new McpLocationStore(ctx, config)
    this.github = new GitHubSkillManager(ctx, config)
    this.skills = new SkillLocationStore(ctx, config, (dir, name) => this.github.forgetGitHubSource(dir, name))
  }

  listMcp(): Promise<McpLocation[]> {
    return this.mcp.listMcp()
  }

  addMcp(input: McpInput): Promise<string> {
    return this.mcp.addMcp(input)
  }

  removeMcp(id: string): Promise<boolean> {
    return this.mcp.removeMcp(id)
  }

  updateMcp(id: string, input: McpUpdateInput): Promise<boolean> {
    return this.mcp.updateMcp(id, input)
  }

  listSkills(): Promise<SkillLocation[]> {
    return this.skills.listSkills()
  }

  addSkill(dir: string, projectPath?: string): Promise<string> {
    return this.skills.addSkill(dir, projectPath)
  }

  removeSkill(name: string, entryDir?: string): Promise<boolean> {
    return this.skills.removeSkill(name, entryDir)
  }

  updateSkill(name: string, dir: string, entryDir?: string): Promise<boolean> {
    return this.skills.updateSkill(name, dir, entryDir)
  }

  importSkillFromGitHub(url: string, projectPath?: string): Promise<string> {
    return this.github.importSkillFromGitHub(url, projectPath)
  }

  checkSkillUpdate(name: string, entryDir?: string): Promise<SkillUpdateStatus> {
    return this.github.checkSkillUpdate(name, entryDir)
  }

  associateGitHubSkillSource(name: string, url: string, entryDir?: string): Promise<SkillUpdateStatus> {
    return this.github.associateGitHubSkillSource(name, url, entryDir)
  }

  dissociateGitHubSkillSource(name: string, entryDir?: string): Promise<boolean> {
    return this.github.dissociateGitHubSkillSource(name, entryDir)
  }

  updateSkillFromGitHub(name: string, entryDir?: string): Promise<{ revision: string }> {
    return this.github.updateSkillFromGitHub(name, entryDir)
  }
}
