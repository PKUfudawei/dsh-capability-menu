import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
export type PolicyContext = Agent | string | undefined;
export declare function presetOf(ctx: Context, context: PolicyContext): string | undefined;
//# sourceMappingURL=preset-policy.d.ts.map