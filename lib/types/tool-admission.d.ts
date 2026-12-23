import { type Context } from '@deepseek-ai/cordis';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ScopeKey } from '@deepseek-ai/dsh-scope';
import { type PtcRoot } from './ptc-admission.ts';
type Admission = (name: string, agent: Agent) => boolean;
type ToolRegistry = Pick<Context['tools'], 'getAll'>;
export declare function getUnfilteredToolSchemas(tools: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[];
/** Resolve a PTC program binding that tools.get(name, agent) cannot see. */
export declare function getPtcToolBinding(tools: ToolRegistry, scope: unknown, name: string): {
    root: PtcRoot;
    definition: ToolDefinition;
} | undefined;
export declare function installToolAdmission(ctx: Context, isAdmitted: Admission): boolean;
export {};
//# sourceMappingURL=tool-admission.d.ts.map