import { type Context } from '@deepseek-ai/cordis';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ScopeKey } from '@deepseek-ai/dsh-scope';
type Admission = (name: string, agent: Agent) => boolean;
type ToolRegistry = Pick<Context['tools'], 'getAll'>;
export declare function getUnfilteredToolSchemas(tools: ToolRegistry, scope?: ScopeKey): readonly ToolDefinition[];
export declare function installToolAdmission(ctx: Context, isAdmitted: Admission): boolean;
export {};
//# sourceMappingURL=tool-admission.d.ts.map