import type { CapabilityClass } from './policy-rules.ts';
import type { PolicyOverrides } from './preset-policy.ts';
/** Reserved management scope, never a real agent preset. */
export declare const SHARED_POLICY = "@capability-menu/defaults";
export type PolicyEdit = {
    kind: 'tools' | 'skills' | 'servers';
    id: string;
    tier: CapabilityClass | null;
};
export type InheritedChoices = {
    tools: string[];
    skills: string[];
};
export interface SkillSyncPreview {
    source: string;
    targets: {
        preset: string;
        changes: {
            id: string;
            before: CapabilityClass;
            after: CapabilityClass;
        }[];
        skipped: string[];
        counts: Record<CapabilityClass, number>;
    }[];
    /** Exact preview fingerprint; changed policies/catalogs require another preview. */
    revision: string;
}
export declare function defaultTier(defaults: PolicyOverrides, kind: 'tool' | 'skill', name: string, server: string): CapabilityClass | undefined;
//# sourceMappingURL=policy-defaults.d.ts.map