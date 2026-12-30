/** Current per-mode policy contract, shared by the host and browser. */
export declare const CAPABILITY_TIERS: readonly ["resident", "on-demand", "disabled"];
export type CapabilityClass = (typeof CAPABILITY_TIERS)[number];
export declare const DEFAULT_META_TOOLS: readonly ["meta_search", "meta_invoke"];
export type PolicyKind = 'tools' | 'skills';
export interface PolicyChoices {
    tools: Record<string, CapabilityClass>;
    skills: Record<string, CapabilityClass>;
}
export interface PolicyEdit {
    kind: PolicyKind;
    id: string;
    tier: CapabilityClass;
}
export interface PolicyBatch {
    preset: string;
    changes: PolicyEdit[];
}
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
    /** A changed policy or catalog requires another preview. */
    revision: string;
}
export declare const emptyChoices: () => PolicyChoices;
export declare function assertMode(preset: string): void;
export declare function validateEdit(change: PolicyEdit): void;
export declare function validateChoices(value: unknown): PolicyChoices;
//# sourceMappingURL=policy-types.d.ts.map