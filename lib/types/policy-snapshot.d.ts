/**
 * Versioned, human-readable snapshots of one mode's explicit capability policy.
 *
 * A snapshot carries only the tier choices stored for an individual mode
 * (tools and skills). It never includes credentials, server definitions,
 * filesystem paths, diagnostics or any other unrelated state. Parsing is
 * strict: unknown fields, unsupported versions, mismatched modes and invalid
 * tiers are rejected instead of being coerced or dropped.
 *
 * This module is pure so both the host and the browser can share it and so it
 * can be unit tested without React or a DOM.
 */
export declare const POLICY_SNAPSHOT_SCHEMA = "dsh-capability-menu/policy";
export declare const POLICY_SNAPSHOT_VERSION = 1;
/** Upper bound for an imported document, in characters. */
export declare const POLICY_SNAPSHOT_MAX_CHARS: number;
/** Upper bound for the number of explicit entries in one snapshot. */
export declare const POLICY_SNAPSHOT_MAX_CHOICES = 4096;
export declare const POLICY_SNAPSHOT_TIERS: readonly ["resident", "on-demand", "disabled"];
export type PolicySnapshotTier = (typeof POLICY_SNAPSHOT_TIERS)[number];
export type PolicySnapshotKind = 'tools' | 'skills';
/** Explicit tool and skill tiers stored for one mode, grouped by capability kind. */
export interface PolicyChoiceMaps {
    tools: Record<string, PolicySnapshotTier>;
    skills: Record<string, PolicySnapshotTier>;
}
export interface PolicySnapshot {
    /** Identifies this document as a capability-menu policy snapshot. */
    schema: typeof POLICY_SNAPSHOT_SCHEMA;
    /** Snapshot format version; bump when the shape changes. */
    version: typeof POLICY_SNAPSHOT_VERSION;
    /** Version of @daweifu/capability-menu that produced the snapshot. */
    pluginVersion: string;
    /** Id of the mode (preset) the choices belong to. */
    mode: string;
    /** Explicit choices stored for that mode only. */
    choices: PolicyChoiceMaps;
}
export type PolicySnapshotErrorCode = 'too-large' | 'invalid-json' | 'invalid-shape' | 'unknown-field' | 'invalid-schema' | 'unsupported-version' | 'invalid-plugin-version' | 'invalid-mode' | 'mode-mismatch' | 'invalid-id' | 'invalid-tier' | 'too-many-choices' | 'mandatory';
/** A rejected snapshot. `detail` names the offending field, id or value. */
export declare class PolicySnapshotError extends Error {
    readonly code: PolicySnapshotErrorCode;
    readonly detail: string;
    constructor(code: PolicySnapshotErrorCode, detail: string);
}
/** One explicit tier as the existing `setPolicyChoices` save path expects it. */
export interface PolicySnapshotChoice {
    kind: PolicySnapshotKind;
    id: string;
    tier: PolicySnapshotTier;
}
export interface PolicySnapshotInput {
    pluginVersion: string;
    mode: string;
    choices: PolicyChoiceMaps;
    /** Mandatory tools are always resident; they are omitted from the export. */
    mandatoryTools?: Iterable<string>;
}
export interface PolicySnapshotOptions {
    /** Current mandatory meta tools; a snapshot that tries to change them is rejected. */
    mandatoryTools?: Iterable<string>;
}
/** Build a canonical snapshot from the current mode's stored choices. */
export declare function createPolicySnapshot(input: PolicySnapshotInput): PolicySnapshot;
/** Serialize a snapshot as readable, deterministic JSON with a trailing newline. */
export declare function serializePolicySnapshot(snapshot: PolicySnapshot): string;
/**
 * Strictly parse and validate a snapshot for `expectedMode`.
 *
 * Throws {@link PolicySnapshotError} for anything that is not a well-formed
 * version-1 snapshot for the current mode. Never mutates any state.
 */
export declare function parsePolicySnapshot(text: string, expectedMode: string, options?: PolicySnapshotOptions): PolicySnapshot;
/**
 * Flatten a snapshot into the ordered `PolicyChoice[]` accepted by the existing
 * `setPolicyChoices` RPC / `PolicySaveQueue`. Mandatory tools are rejected.
 */
export declare function snapshotToChoices(snapshot: PolicySnapshot, options?: PolicySnapshotOptions): PolicySnapshotChoice[];
//# sourceMappingURL=policy-snapshot.d.ts.map