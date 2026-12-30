import { type PolicyBatch, type PolicyKind } from './policy-types.ts';
export declare function createModePolicyStore(file: string, mandatory: ReadonlySet<string>): Promise<{
    choices(preset: string): import("./policy-types.ts").PolicyChoices;
    tier(preset: string | undefined, kind: PolicyKind, id: string): "resident" | "on-demand" | "disabled";
    write(batches: PolicyBatch[], validate?: () => Promise<void>): Promise<void>;
}>;
//# sourceMappingURL=mode-policy.d.ts.map