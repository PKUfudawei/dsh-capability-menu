import { homedir } from 'node:os';
import { join } from 'node:path';
import { GitHubSkillManager } from "./github-skills.js";
import { McpLocationStore } from "./mcp-locations.js";
import { defaultPatchFile } from "./patch-file.js";
import { SkillLocationStore } from "./skill-locations.js";
export { MCP_CLIENT_PLUGIN } from "./mcp-locations.js";
export { describeSkillEntry, isProjectSkillsDir } from "./skill-files.js";
export function defaultLocationConfig() {
    return {
        patchFile: defaultPatchFile(),
        skillsDir: defaultSkillsDir(),
    };
}
/** Default skill root: the user root `skill-filesystem` scans with no config. */
export function defaultSkillsDir() {
    const home = process.env['DSH_HOME'];
    if (home !== undefined && home.length > 0)
        return join(home, 'skills');
    return join(homedir(), '.dsh', 'skills');
}
/** Public location API; each store owns one persistence mechanism. */
export class LocationRegistry {
    mcp;
    skills;
    github;
    constructor(ctx, config) {
        this.mcp = new McpLocationStore(ctx, config);
        this.github = new GitHubSkillManager(ctx, config);
        this.skills = new SkillLocationStore(ctx, config, (dir, name) => this.github.forgetGitHubSource(dir, name));
    }
    listMcp() {
        return this.mcp.listMcp();
    }
    addMcp(input) {
        return this.mcp.addMcp(input);
    }
    removeMcp(id) {
        return this.mcp.removeMcp(id);
    }
    updateMcp(id, input) {
        return this.mcp.updateMcp(id, input);
    }
    listSkills() {
        return this.skills.listSkills();
    }
    addSkill(dir, projectPath) {
        return this.skills.addSkill(dir, projectPath);
    }
    removeSkill(name, entryDir) {
        return this.skills.removeSkill(name, entryDir);
    }
    updateSkill(name, dir, entryDir) {
        return this.skills.updateSkill(name, dir, entryDir);
    }
    importSkillFromGitHub(url, projectPath) {
        return this.github.importSkillFromGitHub(url, projectPath);
    }
    checkSkillUpdate(name, entryDir) {
        return this.github.checkSkillUpdate(name, entryDir);
    }
    associateGitHubSkillSource(name, url, entryDir) {
        return this.github.associateGitHubSkillSource(name, url, entryDir);
    }
    dissociateGitHubSkillSource(name, entryDir) {
        return this.github.dissociateGitHubSkillSource(name, entryDir);
    }
    updateSkillFromGitHub(name, entryDir) {
        return this.github.updateSkillFromGitHub(name, entryDir);
    }
}
//# sourceMappingURL=locations.js.map