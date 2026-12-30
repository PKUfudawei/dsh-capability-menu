var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
import { withAgentPresetScope } from "../registry.js";
import { getUnfilteredToolSchemas } from "../tool-admission.js";
import { TypertRemoteService, Remote } from '@deepseek-ai/dsh-typert-protocol';
import yaml from 'js-yaml';
import { describeSkillEntry, isProjectSkillsDir } from "../locations.js";
import { ADOPTABLE_SKILL_SOURCES, PROJECT_SKILL_SOURCES } from "../constants.js";
import { checkSelfUpdate, installSelfUpdate, switchSelfToNpm } from "./self-update.js";
import { basename, dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { assertMode } from "../policy-types.js";
/**
 * Host-side remote face for the 能力菜单 tab. Every method delegates to the
 * policy service installed by `@daweifu/capability-menu/policy`; the registry
 * sibling (`capability`) must be mounted for `classifyAll` to return anything.
 *
 * The service registers under a distinct key (`capabilityPolicyGateway`) so it
 * does not collide with the `capabilityPolicy` service the policy plugin
 * provides; the Typert wire namespace is still `capabilityPolicy` (matching
 * the client remote descriptors), and the gateway reads the real policy
 * service through `this.ctx.capabilityPolicy`.
 */
let CapabilityPolicyGateway = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _checkSelfUpdate_decorators;
    let _installSelfUpdate_decorators;
    let _switchSelfToNpm_decorators;
    let _classifyAll_decorators;
    let _setPolicyChoices_decorators;
    let _getPolicyChoices_decorators;
    let _previewSkillSync_decorators;
    let _syncSkills_decorators;
    let _getDiagnostics_decorators;
    let _refresh_decorators;
    let _getDetail_decorators;
    let _getSearchMetadata_decorators;
    let _updateSearchMetadata_decorators;
    let _getSearchSettings_decorators;
    let _importSearchSettings_decorators;
    let _updateSummaryMaxChars_decorators;
    let _listSkillDir_decorators;
    let _readSkillFile_decorators;
    let _getCatalogDocs_decorators;
    let _listLocations_decorators;
    let _addLocation_decorators;
    let _removeLocation_decorators;
    let _updateLocation_decorators;
    let _listSkillLocations_decorators;
    let _addSkillLocation_decorators;
    let _importSkillFromGitHub_decorators;
    let _adoptSkillLocation_decorators;
    let _removeSkillLocation_decorators;
    let _updateSkillLocation_decorators;
    let _dissociateGitHubSkillSource_decorators;
    let _checkSkillUpdate_decorators;
    let _associateGitHubSkillSource_decorators;
    let _updateSkillFromGitHub_decorators;
    let _catalogVersion_decorators;
    return class CapabilityPolicyGateway extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _checkSelfUpdate_decorators = [Remote('checkSelfUpdate')];
            _installSelfUpdate_decorators = [Remote('installSelfUpdate')];
            _switchSelfToNpm_decorators = [Remote('switchSelfToNpm')];
            _classifyAll_decorators = [Remote('classifyAll')];
            _setPolicyChoices_decorators = [Remote('setPolicyChoices')];
            _getPolicyChoices_decorators = [Remote('getPolicyChoices')];
            _previewSkillSync_decorators = [Remote('previewSkillSync')];
            _syncSkills_decorators = [Remote('syncSkills')];
            _getDiagnostics_decorators = [Remote('getDiagnostics')];
            _refresh_decorators = [Remote('refresh')];
            _getDetail_decorators = [Remote('getDetail')];
            _getSearchMetadata_decorators = [Remote('getSearchMetadata')];
            _updateSearchMetadata_decorators = [Remote('updateSearchMetadata')];
            _getSearchSettings_decorators = [Remote('getSearchSettings')];
            _importSearchSettings_decorators = [Remote('importSearchSettings')];
            _updateSummaryMaxChars_decorators = [Remote('updateSummaryMaxChars')];
            _listSkillDir_decorators = [Remote('listSkillDir')];
            _readSkillFile_decorators = [Remote('readSkillFile')];
            _getCatalogDocs_decorators = [Remote('getCatalogDocs')];
            _listLocations_decorators = [Remote('listLocations')];
            _addLocation_decorators = [Remote('addLocation')];
            _removeLocation_decorators = [Remote('removeLocation')];
            _updateLocation_decorators = [Remote('updateLocation')];
            _listSkillLocations_decorators = [Remote('listSkillLocations')];
            _addSkillLocation_decorators = [Remote('addSkillLocation')];
            _importSkillFromGitHub_decorators = [Remote('importSkillFromGitHub')];
            _adoptSkillLocation_decorators = [Remote('adoptSkillLocation')];
            _removeSkillLocation_decorators = [Remote('removeSkillLocation')];
            _updateSkillLocation_decorators = [Remote('updateSkillLocation')];
            _dissociateGitHubSkillSource_decorators = [Remote('dissociateGitHubSkillSource')];
            _checkSkillUpdate_decorators = [Remote('checkSkillUpdate')];
            _associateGitHubSkillSource_decorators = [Remote('associateGitHubSkillSource')];
            _updateSkillFromGitHub_decorators = [Remote('updateSkillFromGitHub')];
            _catalogVersion_decorators = [Remote('catalogVersion')];
            __esDecorate(this, null, _checkSelfUpdate_decorators, { kind: "method", name: "checkSelfUpdate", static: false, private: false, access: { has: obj => "checkSelfUpdate" in obj, get: obj => obj.checkSelfUpdate }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _installSelfUpdate_decorators, { kind: "method", name: "installSelfUpdate", static: false, private: false, access: { has: obj => "installSelfUpdate" in obj, get: obj => obj.installSelfUpdate }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _switchSelfToNpm_decorators, { kind: "method", name: "switchSelfToNpm", static: false, private: false, access: { has: obj => "switchSelfToNpm" in obj, get: obj => obj.switchSelfToNpm }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _classifyAll_decorators, { kind: "method", name: "classifyAll", static: false, private: false, access: { has: obj => "classifyAll" in obj, get: obj => obj.classifyAll }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _setPolicyChoices_decorators, { kind: "method", name: "setPolicyChoices", static: false, private: false, access: { has: obj => "setPolicyChoices" in obj, get: obj => obj.setPolicyChoices }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _getPolicyChoices_decorators, { kind: "method", name: "getPolicyChoices", static: false, private: false, access: { has: obj => "getPolicyChoices" in obj, get: obj => obj.getPolicyChoices }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _previewSkillSync_decorators, { kind: "method", name: "previewSkillSync", static: false, private: false, access: { has: obj => "previewSkillSync" in obj, get: obj => obj.previewSkillSync }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _syncSkills_decorators, { kind: "method", name: "syncSkills", static: false, private: false, access: { has: obj => "syncSkills" in obj, get: obj => obj.syncSkills }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _getDiagnostics_decorators, { kind: "method", name: "getDiagnostics", static: false, private: false, access: { has: obj => "getDiagnostics" in obj, get: obj => obj.getDiagnostics }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _refresh_decorators, { kind: "method", name: "refresh", static: false, private: false, access: { has: obj => "refresh" in obj, get: obj => obj.refresh }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _getDetail_decorators, { kind: "method", name: "getDetail", static: false, private: false, access: { has: obj => "getDetail" in obj, get: obj => obj.getDetail }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _getSearchMetadata_decorators, { kind: "method", name: "getSearchMetadata", static: false, private: false, access: { has: obj => "getSearchMetadata" in obj, get: obj => obj.getSearchMetadata }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updateSearchMetadata_decorators, { kind: "method", name: "updateSearchMetadata", static: false, private: false, access: { has: obj => "updateSearchMetadata" in obj, get: obj => obj.updateSearchMetadata }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _getSearchSettings_decorators, { kind: "method", name: "getSearchSettings", static: false, private: false, access: { has: obj => "getSearchSettings" in obj, get: obj => obj.getSearchSettings }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _importSearchSettings_decorators, { kind: "method", name: "importSearchSettings", static: false, private: false, access: { has: obj => "importSearchSettings" in obj, get: obj => obj.importSearchSettings }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updateSummaryMaxChars_decorators, { kind: "method", name: "updateSummaryMaxChars", static: false, private: false, access: { has: obj => "updateSummaryMaxChars" in obj, get: obj => obj.updateSummaryMaxChars }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _listSkillDir_decorators, { kind: "method", name: "listSkillDir", static: false, private: false, access: { has: obj => "listSkillDir" in obj, get: obj => obj.listSkillDir }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _readSkillFile_decorators, { kind: "method", name: "readSkillFile", static: false, private: false, access: { has: obj => "readSkillFile" in obj, get: obj => obj.readSkillFile }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _getCatalogDocs_decorators, { kind: "method", name: "getCatalogDocs", static: false, private: false, access: { has: obj => "getCatalogDocs" in obj, get: obj => obj.getCatalogDocs }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _listLocations_decorators, { kind: "method", name: "listLocations", static: false, private: false, access: { has: obj => "listLocations" in obj, get: obj => obj.listLocations }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _addLocation_decorators, { kind: "method", name: "addLocation", static: false, private: false, access: { has: obj => "addLocation" in obj, get: obj => obj.addLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _removeLocation_decorators, { kind: "method", name: "removeLocation", static: false, private: false, access: { has: obj => "removeLocation" in obj, get: obj => obj.removeLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updateLocation_decorators, { kind: "method", name: "updateLocation", static: false, private: false, access: { has: obj => "updateLocation" in obj, get: obj => obj.updateLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _listSkillLocations_decorators, { kind: "method", name: "listSkillLocations", static: false, private: false, access: { has: obj => "listSkillLocations" in obj, get: obj => obj.listSkillLocations }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _addSkillLocation_decorators, { kind: "method", name: "addSkillLocation", static: false, private: false, access: { has: obj => "addSkillLocation" in obj, get: obj => obj.addSkillLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _importSkillFromGitHub_decorators, { kind: "method", name: "importSkillFromGitHub", static: false, private: false, access: { has: obj => "importSkillFromGitHub" in obj, get: obj => obj.importSkillFromGitHub }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _adoptSkillLocation_decorators, { kind: "method", name: "adoptSkillLocation", static: false, private: false, access: { has: obj => "adoptSkillLocation" in obj, get: obj => obj.adoptSkillLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _removeSkillLocation_decorators, { kind: "method", name: "removeSkillLocation", static: false, private: false, access: { has: obj => "removeSkillLocation" in obj, get: obj => obj.removeSkillLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updateSkillLocation_decorators, { kind: "method", name: "updateSkillLocation", static: false, private: false, access: { has: obj => "updateSkillLocation" in obj, get: obj => obj.updateSkillLocation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _dissociateGitHubSkillSource_decorators, { kind: "method", name: "dissociateGitHubSkillSource", static: false, private: false, access: { has: obj => "dissociateGitHubSkillSource" in obj, get: obj => obj.dissociateGitHubSkillSource }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _checkSkillUpdate_decorators, { kind: "method", name: "checkSkillUpdate", static: false, private: false, access: { has: obj => "checkSkillUpdate" in obj, get: obj => obj.checkSkillUpdate }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _associateGitHubSkillSource_decorators, { kind: "method", name: "associateGitHubSkillSource", static: false, private: false, access: { has: obj => "associateGitHubSkillSource" in obj, get: obj => obj.associateGitHubSkillSource }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updateSkillFromGitHub_decorators, { kind: "method", name: "updateSkillFromGitHub", static: false, private: false, access: { has: obj => "updateSkillFromGitHub" in obj, get: obj => obj.updateSkillFromGitHub }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _catalogVersion_decorators, { kind: "method", name: "catalogVersion", static: false, private: false, access: { has: obj => "catalogVersion" in obj, get: obj => obj.catalogVersion }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['capabilityPolicy', 'capability', 'skills', 'tools'];
        constructor(ctx) {
            super(ctx, 'capabilityPolicyGateway', { namespace: 'capabilityPolicy' });
            __runInitializers(this, _instanceExtraInitializers);
        }
        async checkSelfUpdate() {
            return checkSelfUpdate();
        }
        async installSelfUpdate(version) {
            await installSelfUpdate(version);
        }
        async switchSelfToNpm(version) {
            await switchSelfToNpm(version);
        }
        /** Classify every capability currently indexed by `ctx.capability`. */
        async classifyAll(preset) {
            const rows = [...this.ctx.capabilityPolicy.classifyAll(preset)];
            if (!preset)
                return rows;
            const presets = this.ctx.get('agentPresets');
            if (!presets)
                return rows;
            return withAgentPresetScope(presets, preset, async (scope) => {
                const skills = new Map((await this.ctx.skills.list({ scope })).map(skill => [skill.name, skill]));
                const tools = new Set(getUnfilteredToolSchemas(this.ctx.tools, scope).map(tool => tool.name));
                return rows.filter(row => row.kind === 'tool' ? tools.has(row.id) : skills.has(row.id)).map(row => {
                    const skill = row.kind === 'skill' ? skills.get(row.id) : undefined;
                    return skill ? { ...row, source: skill.source, path: skill.resourceBase?.kind === 'directory' ? skill.resourceBase.path : undefined } : row;
                });
            });
        }
        async setPolicyChoices(preset, changes) {
            assertMode(preset);
            await this.ctx.capabilityPolicy.setOverrides(preset, changes);
        }
        /**
         * Explicit tool and skill tiers stored for one individual mode, for the
         * policy export. Server overrides, credentials, paths and diagnostics are
         * deliberately left out of this read-only view.
         */
        async getPolicyChoices(preset) {
            assertMode(preset);
            const { tools, skills } = this.ctx.capabilityPolicy.getOverrides(preset);
            return {
                tools: Object.fromEntries(Object.entries(tools)),
                skills: Object.fromEntries(Object.entries(skills)),
            };
        }
        async previewSkillSync(source, targets) {
            if (!source.trim() || !Array.isArray(targets) || targets.length === 0 || targets.some(id => !id.trim() || id === source) || new Set(targets).size !== targets.length)
                throw new Error('Select distinct destination modes');
            const skills = (await this.classifyAll(source)).filter(row => row.kind === 'skill').sort((a, b) => a.id.localeCompare(b.id));
            const rows = [];
            for (const preset of [...targets].sort()) {
                const available = new Map((await this.classifyAll(preset)).filter(row => row.kind === 'skill').map(row => [row.id, row.class]));
                const changes = skills.filter(row => available.has(row.id)).map(row => ({ id: row.id, before: available.get(row.id), after: row.class }));
                const counts = { resident: 0, 'on-demand': 0, disabled: 0 };
                for (const change of changes)
                    counts[change.after]++;
                rows.push({ preset, changes, skipped: skills.filter(row => !available.has(row.id)).map(row => row.id), counts });
            }
            const data = { source, targets: rows };
            return { ...data, revision: createHash('sha256').update(JSON.stringify(data)).digest('hex') };
        }
        async syncSkills(source, targets, revision) {
            const preview = await this.previewSkillSync(source, targets);
            if (preview.revision !== revision)
                throw new Error('Settings changed; preview the sync again');
            await this.ctx.capabilityPolicy.setModePolicies(preview.targets.map(row => ({ preset: row.preset, changes: row.changes.map(change => ({ kind: 'skills', id: change.id, tier: change.after })) })), async () => {
                if ((await this.previewSkillSync(source, targets)).revision !== revision)
                    throw new Error('Settings changed; preview the sync again');
            });
        }
        /** Explain filtered, overridden, broken, empty, and unbrowseable inventory states. */
        getDiagnostics() {
            return this.ctx.capability.diagnostics();
        }
        /**
         * Rebuild the capability catalog now and resolve once it has converged.
         * The UI calls this after registering a new source (an MCP server or a
         * skill directory) so the list reflects it without waiting for the
         * scheduler's debounce window.
         */
        async refresh() {
            await this.ctx.capability.refresh();
        }
        /** Resolve one capability's full detail (schema, description; skill body optional). */
        async getDetail(id, preset) {
            const presets = this.ctx.get('agentPresets');
            if (preset && presets)
                return withAgentPresetScope(presets, preset, scope => this.ctx.capability.getDetail(id, undefined, { scope }));
            return this.ctx.capability.getDetail(id);
        }
        getSearchMetadata(id, kind) {
            return this.ctx.capability.getSearchMetadata(id, kind);
        }
        async updateSearchMetadata(input) {
            await this.ctx.capability.updateSearchMetadata(input);
        }
        async getSearchSettings() {
            return this.ctx.capability.getSearchSettings();
        }
        async importSearchSettings(input) {
            await this.ctx.capability.importSearchSettings(input);
        }
        async updateSummaryMaxChars(value) {
            await this.ctx.capability.updateSummaryMaxChars(value);
        }
        /** List a skill's directory children (one level deep; optional subpath). */
        async listSkillDir(id, relPath) {
            return this.ctx.capability.listSkillDir(id, relPath);
        }
        /** Read a text file inside a skill's directory. */
        async readSkillFile(id, relPath) {
            return this.ctx.capability.readSkillFile(id, relPath);
        }
        /** Return the effective rules and summaries from the same index as meta_search. */
        async getCatalogDocs(preset) {
            const rows = await this.classifyAll(preset);
            const summaryMaxChars = this.ctx.capability.summaryMaxChars();
            const searchSettingsEnabled = this.ctx.capability.searchSettingsEnabled();
            const settings = { summaryMaxChars, searchSettingsEnabled };
            const policyYaml = yaml.dump({
                mode: preset,
                metaTools: [...this.ctx.capabilityPolicy.metaTools()],
                tools: Object.fromEntries(rows.filter(row => row.kind === 'tool').map(row => [row.id, row.class])),
                skills: Object.fromEntries(rows.filter(row => row.kind === 'skill').map(row => [row.id, row.class])),
            });
            const available = preset ? new Set(rows.map(row => `${row.kind}:${row.id}`)) : undefined;
            const onDemand = this.ctx.capability.search({ maxResults: Number.MAX_SAFE_INTEGER })
                .filter(row => !available || available.has(`${row.kind}:${row.id}`))
                .filter(row => this.ctx.capabilityPolicy.classifyCapability(row.id, row.kind, preset) === 'on-demand')
                .map(row => ({ id: row.id, kind: row.kind, summary: row.summary,
                ...(row.server !== undefined ? { server: row.server } : {}) }));
            return { policyYaml, ...settings, onDemand };
        }
        // — 注册能力（MCP 服务器 / Skill 目录）—
        //
        // Every mutation edits the patch file and lets dsh hot-reload mount or
        // unmount the source. The gateway never mounts anything itself.
        /** MCP servers declared in the patch file. */
        async listLocations() {
            return this.ctx.capabilityPolicy.listLocations();
        }
        /** Declare a new MCP server. */
        async addLocation(input) {
            return this.ctx.capabilityPolicy.addLocation(input);
        }
        /** Remove a declared MCP server. */
        async removeLocation(id) {
            return this.ctx.capabilityPolicy.removeLocation(id);
        }
        /** Replace a declared MCP server's connection config. */
        async updateLocation(id, input) {
            return this.ctx.capabilityPolicy.updateLocation(id, input);
        }
        /**
         * Skill entries the operator can manage: everything under the user root, plus
         * the project-scoped entries the skill index knows about.
         *
         * dsh discovers a project's skills from `<projectRoot>/.dsh/skills` and
         * `<projectRoot>/.agents/skills` for whichever project the *session* cwd sits
         * in, so reading the user root alone cannot see them. The index records each
         * skill's own directory, which is what lets these rows be edited and removed
         * rather than merely listed.
         */
        async listSkillLocations() {
            const rows = [...await this.ctx.capabilityPolicy.listSkillLocations()];
            const seen = new Set(rows.map(row => `${row.entryDir}\u0000${row.name}`));
            for (const entry of this.ctx.capability.skillDirs()) {
                if (!PROJECT_SKILL_SOURCES.has(entry.source ?? ''))
                    continue;
                const entryDir = dirname(entry.skillDir);
                if (!isProjectSkillsDir(entryDir))
                    continue;
                // `entry.name` is the skill's *declared* name, which need not match the
                // directory dsh found it in. `describeSkillEntry` addresses the entry
                // itself, so it has to be given the directory's own basename — passing the
                // declared name made it look for a directory that does not exist and
                // silently drop the row, leaving such a skill uneditable.
                const entryName = basename(entry.skillDir);
                const key = `${resolve(entryDir)}\u0000${entryName}`;
                if (seen.has(key))
                    continue;
                seen.add(key);
                const row = await describeSkillEntry(entryDir, entryName, 'project');
                if (row !== undefined)
                    rows.push(row);
            }
            return rows;
        }
        /**
         * Register a skill directory: into the user root by default, or into a
         * project's `.dsh/skills` when `projectPath` names a path inside that project.
         * Returns the entry path actually written so the UI can report it.
         */
        async addSkillLocation(dir, projectPath) {
            return this.ctx.capabilityPolicy.addSkillLocation(dir, projectPath);
        }
        /** Clone and validate the selected directory from a public GitHub skill URL. */
        async importSkillFromGitHub(url, projectPath) {
            return this.ctx.capabilityPolicy.importSkillFromGitHub(url, projectPath);
        }
        /**
         * Adopt a skill that already lives in a user-level root this plugin reads but
         * does not manage (`~/.agents/skills`, custom dirs) by linking its own
         * directory into the user root. The content is untouched — this is exactly how
         * the entries already in `~/.dsh/skills` are set up — and the skill becomes
         * editable afterwards. Returns the entry path written.
         *
         * A skill that ships inside an agent preset is refused: linking it into the
         * user root would make it global, which is the opposite of what a preset
         * skill is for. It is also the same check the UI applies (it hides the button),
         * repeated here because the source label alone cannot tell a preset's
         * `customSkillDirs` from a user's.
         */
        async adoptSkillLocation(name) {
            const skillName = name.trim();
            const record = this.ctx.capability.get(skillName, 'skill');
            const dir = record?.origin.path;
            const source = record?.origin.source;
            const preset = record?.origin.preset;
            if (preset !== undefined) {
                throw new Error(`该技能由模式 ${preset} 提供，不支持纳入管理（纳入管理会把它变成全局技能）`);
            }
            if (dir === undefined)
                throw new Error(`该技能没有可链接的目录，无法纳入管理：${name}`);
            // The client can still show its previous source while the registry refreshes
            // after a successful link. Treat a repeated click as success when the skill
            // is already in the managed user root.
            if (source === 'user-dsh') {
                const existing = (await this.ctx.capabilityPolicy.listSkillLocations())
                    .find(row => row.root === 'user' && (row.skillName ?? row.name) === skillName);
                if (existing !== undefined)
                    return existing.path;
            }
            if (source === undefined || !ADOPTABLE_SKILL_SOURCES.has(source)) {
                throw new Error(`该技能来自 ${source ?? '未知来源'}，不支持纳入管理`);
            }
            return this.ctx.capabilityPolicy.addSkillLocation(dir);
        }
        /** Unregister a skill entry; `entryDir` addresses a project entry. */
        async removeSkillLocation(name, entryDir) {
            return this.ctx.capabilityPolicy.removeSkillLocation(name, entryDir);
        }
        /** Repoint a registered skill entry at a different directory. */
        async updateSkillLocation(name, dir, entryDir) {
            return this.ctx.capabilityPolicy.updateSkillLocation(name, dir, entryDir);
        }
        async dissociateGitHubSkillSource(name, entryDir) {
            return this.ctx.capabilityPolicy.dissociateGitHubSkillSource(name, entryDir);
        }
        async checkSkillUpdate(name, entryDir) {
            return this.ctx.capabilityPolicy.checkSkillUpdate(name, entryDir);
        }
        async associateGitHubSkillSource(name, url, entryDir) {
            return this.ctx.capabilityPolicy.associateGitHubSkillSource(name, url, entryDir);
        }
        async updateSkillFromGitHub(name, entryDir) {
            return this.ctx.capabilityPolicy.updateSkillFromGitHub(name, entryDir);
        }
        /**
         * The registry's catalog version — one number, cheap enough to poll. The
         * management page uses it to notice changes the wire never announces (a file
         * dropped into an already-registered skill directory reindexes the host via
         * `skills/change`, which is not a forwarded event), and only re-reads
         * `classifyAll` when the number actually moved.
         *
         * Appended at the end of the class on purpose: the client-side descriptors in
         * `src/client/remote.ts` carry each method's `sourceLocation` line, and
         * inserting here would shift every line below it.
         */
        catalogVersion() {
            return this.ctx.capability.version();
        }
    };
})();
export { CapabilityPolicyGateway };
/** Register the remote gateway on a context. */
export const name = 'capability-menu-remote';
export const inject = ['capabilityPolicy', 'capability'];
export function apply(ctx) {
    ctx.plugin(CapabilityPolicyGateway);
}
//# sourceMappingURL=remote.js.map