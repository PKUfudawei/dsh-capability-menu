import { type Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
type Admission = (name: string, agent: Agent) => boolean;
/** Keep ordinary discovery/loading intact, including concurrent meta_search calls. */
export declare function installSkillDirectoryAdmission(ctx: Context, resident: Admission): void;
export {};
//# sourceMappingURL=skill-directory-admission.d.ts.map