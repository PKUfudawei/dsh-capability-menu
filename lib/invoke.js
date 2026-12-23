/**
 * Model-facing `meta_invoke` tool: unified execution/loading of capabilities.
 *
 * @module @daweifu/capability-menu (invoke plugin)
 */
import z from '@deepseek-ai/schemastery';
import { ToolCallId } from '@deepseek-ai/dsh-llm';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { isModelInvocable, renderSkillContent } from '@deepseek-ai/dsh-skill';
import { getPtcToolBinding } from "./tool-admission.js";
import { runWithPtcForward } from "./ptc-admission.js";
export const name = 'capability-menu-invoke';
export const inject = ['capability', 'tools', 'skills'];
/** Validate and default the tool configuration. */
export const Config = z.object({
    forwardMode: z.union(['direct', 'resolve']).default('direct'),
});
/**
 * Register the `meta_invoke` tool.
 *
 * Dispatch is by the explicit `kind` argument (no id-prefix parsing).
 *
 * - Tools (`kind: 'tool'`, e.g. `mcp__gongfeng__create_issue` or a harness-native
 *   tool such as `bash`): forwards to the underlying tool call via the official
 *   `ctx.tools.execute` pipeline, preserving the agent and cancellation signal.
 *   `forwardMode: 'resolve'` instead returns the target schema so the model can
 *   call the tool directly.
 * - Skills (`kind: 'skill'`, id is the bare skill name): loads the full skill
 *   instructions and returns them as `<skill_content>` — no args, no script
 *   execution (matches the existing `skill` tool semantics).
 */
export function apply(ctx, config = {}) {
    const forwardMode = config.forwardMode ?? 'direct';
    if (forwardMode !== 'direct' && forwardMode !== 'resolve') {
        throw new Error(`forwardMode must be "direct" or "resolve", received "${String(forwardMode)}"`);
    }
    // Per-session dedup for loaded skills. Re-loading an already-injected skill
    // only returns a short reminder instead of re-injecting the full
    // instructions, saving tokens (mirrors synapse's `_loaded_skills`). Keyed by
    // the agent object so two sessions in the same process never share state; a
    // WeakMap lets entries be collected with the agent. Without an agent context
    // (headless dispatch) nothing is cached.
    const loadedSkills = new WeakMap();
    const tool = defineTool({
        name: 'meta_invoke',
        description: 'Execute a capability by its exact id (from meta_search) and kind. For tools, forwards args to the underlying tool. For skills, loads the full instructions; pass force:true to reload changed instructions in the current session. Always pass the kind reported by meta_search.',
        parameters: {
            id: { type: 'string', required: true, description: 'Capability id from meta_search, e.g. mcp__gongfeng__create_issue or frontend-design.' },
            kind: { type: 'string', enum: ['tool', 'skill'], required: true, description: 'Capability kind reported by meta_search for this id.' },
            args: {
                type: 'object',
                additionalProperties: true,
                description: 'Arguments for the target tool, passed directly. Each property must be a valid value for the target tool schema (the parameter object from meta_search detail). ' +
                    'Do NOT wrap these in another {id, kind, args} object, and do NOT stringify them — pass them as a structured object. ' +
                    'Skills ignore this field.',
            },
            force: { type: 'boolean', description: 'For Skills, reload current instructions even if already loaded in this session.' },
        },
        output: {
            schema: {
                oneOf: [
                    {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            ok: { type: 'boolean', required: true, const: true },
                            kind: { type: 'string', required: true, const: 'mcp' },
                            id: { type: 'string', required: true },
                            detail: {
                                type: 'object',
                                required: true,
                                additionalProperties: false,
                                properties: {
                                    forwarded: { type: 'boolean', required: true, const: true },
                                    target: { type: 'string', required: true },
                                    content: { type: 'array', required: true, items: { type: 'json' } },
                                },
                            },
                        },
                    },
                    {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            ok: { type: 'boolean', required: true, const: true },
                            kind: { type: 'string', required: true, const: 'skill' },
                            id: { type: 'string', required: true },
                            detail: {
                                type: 'object',
                                required: true,
                                additionalProperties: false,
                                properties: {
                                    name: { type: 'string', required: true },
                                    provider: { type: 'string', required: true },
                                    resourceBase: { type: 'json' },
                                    content: { type: 'string', required: true },
                                },
                            },
                        },
                    },
                    {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            ok: { type: 'boolean', required: true, const: true },
                            kind: { type: 'string', required: true, const: 'resolve' },
                            id: { type: 'string', required: true },
                            detail: {
                                type: 'object',
                                required: true,
                                additionalProperties: false,
                                properties: {
                                    target: { type: 'string', required: true },
                                    kind: { type: 'string', required: true },
                                    name: { type: 'string', required: true },
                                    description: { type: 'string', required: true },
                                    parameters: { type: 'json', required: true },
                                },
                            },
                        },
                    },
                ],
            },
            render: (_args, value) => {
                const result = value;
                if (result.ok && result.kind === 'skill') {
                    return [{ type: 'text', text: renderSkillContent(result.detail) }];
                }
                return [{ type: 'text', text: JSON.stringify(value) }];
            },
        },
        async execute(args, exec) {
            const id = args.id.trim();
            const kind = args.kind;
            if (kind !== 'tool' && kind !== 'skill') {
                throw new Error('meta_invoke: kind must be "tool" or "skill" (the kind meta_search reported for this id)');
            }
            const capability = ctx.capability.get(id, kind);
            if (capability === undefined) {
                throw new Error(`meta_invoke: no ${kind} capability "${id}" is available`);
            }
            // Disabled capabilities are a hard deny at the execution surface: the
            // registry keeps them indexed so the management UI can list them, but the
            // model can never reach a disabled capability through meta_invoke.
            const policy = ctx.get('capabilityPolicy');
            if (policy?.isDisabledCapability(id, kind, exec.agent)) {
                throw new Error(`meta_invoke: ${kind} capability "${id}" is disabled and cannot be invoked`);
            }
            // Tool: forward to the underlying tool execution (an MCP server call or a
            // harness-native tool cataloged under the built-in server) — or resolve its
            // schema.
            if (capability.kind === 'tool') {
                // On-demand tools are omitted from the prompt assembly, not from the
                // caller's tool view. Resolve in that view so session restrictions and
                // preset-scoped definitions apply to both resolve and execution.
                let definition = ctx.tools.get(capability.name, exec.agent);
                let ptcTarget;
                if (definition === undefined) {
                    // PTC roots expose only run_code through tools.get. Their program
                    // bindings live in root.bindings(agent, step).
                    ptcTarget = getPtcToolBinding(ctx.tools, exec.agent, capability.name);
                    definition = ptcTarget?.definition;
                }
                if (definition === undefined) {
                    throw new Error(`meta_invoke: tool "${capability.name}" is not available`);
                }
                if (forwardMode === 'resolve') {
                    return {
                        ok: true,
                        kind: 'resolve',
                        id,
                        detail: {
                            target: capability.name,
                            kind: 'tool',
                            name: definition.name,
                            description: definition.description,
                            parameters: definition.parameters,
                        },
                    };
                }
                // Forward through the host's official executor as a one-call batch.
                // DSH 0.3.0-rc.1 has only this signature; the single-call form the
                // oldest hosts took was removed in DSH 0.2.2+ / 0.3.0 and is no longer worth a branch here.
                // Keep the caller's agent for every target, including MCP and On-demand
                // tools. Executing on the global view would drop the target's session and
                // could bypass restrictions on the caller's tool view.
                // `args.args` is normalized to an argument object first. The declared
                // contract (see `parameters.args`) already rejects a stringified payload
                // before this runs; what is left for `normalizeArgs` is guaranteeing the
                // MCP layer never receives `undefined` (the pipeline rejects that) or a
                // stray non-object, which would otherwise degrade to `{}` downstream.
                const forwarded = normalizeArgs(args.args);
                // A model that nests the meta_invoke envelope inside `args` satisfies the
                // object contract, so it would reach the target as a wrong parameter
                // object and leave the server to report an unrelated missing/unexpected
                // field. Name the mistake instead — and only name it: rewriting `args`
                // risks turning a legitimate call into a wrong one (see issue #10).
                const envelope = envelopeDiagnostic(forwarded, capability.name, definition.parameters);
                if (envelope !== undefined)
                    throw new Error(envelope);
                // No `toolStep` here on purpose. `ctx.tools.execute()` resolves the
                // root's entry directly and only enforces a step's declarations when a
                // step is passed, so omitting it is what keeps an On-demand target
                // reachable after admission hid it from the model's own tool list.
                const call = {
                    type: 'tool-call', id: ToolCallId(`${exec.callId}:meta:${id}`),
                    name: capability.name, arguments: JSON.stringify(forwarded),
                };
                let result;
                if (ptcTarget !== undefined) {
                    // The generic tools.execute() path resolves root.get(name), which is
                    // only run_code on a PTC root. Dispatch through the root's official
                    // pipeline instead, under the short-lived bypass checked by
                    // ptc-admission.ts. The model's own programs never carry that bypass.
                    const { executeToolBatch, ToolExecutionPipeline } = await import('@deepseek-ai/dsh-tools/pipeline');
                    let pipeline = ptcTarget.root.pipeline;
                    if (pipeline === undefined) {
                        // A facade root (dsh-flash-presets) hides its registry in a closure
                        // and has no pipeline; the binding definition is enough to run the
                        // target through the host's ordinary execution pipeline.
                        const definition = ptcTarget.definition;
                        pipeline = new ToolExecutionPipeline(ctx, {
                            get: (name) => name === capability.name ? definition : undefined,
                        });
                    }
                    result = (await runWithPtcForward(ptcTarget.root, () => executeToolBatch({
                        calls: [call],
                        signal: exec.signal,
                        agent: exec.agent,
                        maxParallelToolCalls: 1,
                    }, pipeline))).results[0]?.result;
                }
                else {
                    result = (await ctx.tools.execute({
                        calls: [call],
                        signal: exec.signal,
                        agent: exec.agent,
                    })).results[0]?.result;
                }
                if (result === undefined)
                    throw new Error(`meta_invoke: ${capability.name} returned no result`);
                if (result.isError) {
                    const message = result.content.map(block => block.type === 'text' ? block.text : `[${block.type} content]`).join('\n');
                    throw new Error(message || `meta_invoke: ${capability.name} failed`);
                }
                return {
                    ok: true,
                    kind: 'mcp',
                    id,
                    detail: {
                        forwarded: true,
                        target: capability.name,
                        content: result.content,
                    },
                };
            }
            // Skill: load the full instructions.
            if (capability.kind === 'skill') {
                const name = capability.name;
                // Per-session loaded set (see the WeakMap above); undefined when there
                // is no agent context, in which case nothing is deduped.
                const agent = exec.agent;
                let sessionSkills;
                if (agent !== undefined) {
                    sessionSkills = loadedSkills.get(agent);
                    if (sessionSkills === undefined) {
                        sessionSkills = new Set();
                        loadedSkills.set(agent, sessionSkills);
                    }
                }
                // Already loaded this session → return a short reminder, no re-injection.
                if (sessionSkills?.has(name) === true && args.force !== true) {
                    return {
                        ok: true,
                        kind: 'skill',
                        id,
                        detail: {
                            name,
                            provider: capability.origin.provider,
                            content: `Skill "${name}" is already loaded in this conversation. Read the <skill_content> above and follow it.`,
                        },
                    };
                }
                const lookup = {
                    cwd: exec.agent?.session.header.cwd,
                    signal: exec.signal,
                    scope: exec.agent,
                };
                const skill = await ctx.skills.get(name, lookup).catch(() => undefined);
                if (skill === undefined) {
                    throw new Error(`meta_invoke: skill "${name}" is unknown or no longer available`);
                }
                if (!isModelInvocable(skill)) {
                    throw new Error(`meta_invoke: skill "${name}" is not available for model invocation`);
                }
                sessionSkills?.add(name);
                return {
                    ok: true,
                    kind: 'skill',
                    id,
                    detail: {
                        name: skill.name,
                        provider: skill.provider,
                        ...skill.resourceBase !== undefined ? { resourceBase: { ...skill.resourceBase } } : {},
                        content: skill.content,
                    },
                };
            }
            throw new Error(`meta_invoke: capability id "${id}" has an unrecognized kind`);
        },
        presentCall(args) {
            return {
                card: 'generic',
                title: `Execute capability ${args.id}`,
                kind: args.kind === 'skill' ? 'read' : 'other',
                rawInput: args.id,
            };
        },
    });
    ctx.tools.register(tool);
}
/**
 * Normalize the model-supplied `args` before forwarding them to the target tool.
 *
 * The declared contract (`parameters.args`) is an object and the tool pipeline
 * enforces it before `execute` runs, so this covers only what validation lets
 * through: a missing value on a parameterless call, and `null`. Anything that
 * cannot be forwarded as an MCP argument object is rejected here instead of
 * silently degrading to `{}` at the MCP layer (issue #4).
 */
function normalizeArgs(raw) {
    if (raw === undefined || raw === null)
        return {};
    if (typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('meta_invoke: args must be an object (the target tool parameter object)');
    }
    return raw;
}
/** The three keys of the call envelope models sometimes nest inside `args`. */
const ENVELOPE_KEYS = ['id', 'kind', 'args'];
/**
 * Diagnose a `{ id, kind, args }` envelope nested inside `args`.
 *
 * `args` is forwarded as the target tool's parameter object, so a nested
 * envelope reaches the server as a wrong argument object and surfaces as an
 * unrelated missing/unexpected-field error. Detection is deliberately narrow —
 * an exact key set, `kind: 'tool'`, an `id` equal to the target tool's own name,
 * an object payload, and a target that does not declare `id`/`kind` as real
 * parameters — so a tool whose parameters really are those keys is never
 * affected. Only a diagnostic is returned: `args` is never rewritten, because a
 * wrong-but-plausible call is worse than a loud error.
 *
 * @returns the error message to raise, or `undefined` when `args` is not an envelope.
 */
function envelopeDiagnostic(forwarded, targetName, parameters) {
    const keys = Object.keys(forwarded);
    if (keys.length !== ENVELOPE_KEYS.length)
        return undefined;
    if (!ENVELOPE_KEYS.every(key => keys.includes(key)))
        return undefined;
    if (forwarded['kind'] !== 'tool' || forwarded['id'] !== targetName)
        return undefined;
    const payload = forwarded['args'];
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload))
        return undefined;
    const declared = parameters?.properties;
    if (declared !== undefined && (Object.hasOwn(declared, 'id') || Object.hasOwn(declared, 'kind')))
        return undefined;
    return (`meta_invoke: args looks like a nested { id, kind, args } envelope for "${targetName}" — ` +
        'pass the target tool\'s parameters directly (the parameter object from meta_search detail)');
}
//# sourceMappingURL=invoke.js.map