import { type PolicyChoices, type PolicyBatch } from './policy-types.ts';
import { type SearchSettingsData } from './search-settings-snapshot.ts';
export declare const MENU_STATE_VERSION = 7;
export interface ModePolicy {
    choices: PolicyChoices;
}
export interface SearchState {
    readonly summaryMaxChars?: number;
    readonly descriptions: Map<string, string>;
}
export interface MenuState {
    readonly search: SearchState;
    readonly modes: Record<string, ModePolicy>;
}
export declare function emptyState(): MenuState;
/** Missing files mean no UI choices; malformed files fail instead of losing edits. */
export declare function readMenuState(file: string): Promise<MenuState>;
/** Apply a whole transaction without mutating the original state. */
export declare function editPolicies(state: MenuState, batches: PolicyBatch[]): MenuState;
/** All selected modes commit with one atomic rename, preserving concurrent search edits. */
export declare function writePolicyBatch(file: string, batches: PolicyBatch[]): Promise<MenuState>;
/** Change one search field without replacing tier or unrelated search choices. */
export declare function writeSearchState(file: string, change: {
    readonly summaryMaxChars?: number;
    readonly description?: {
        readonly key: string;
        readonly value?: string;
    };
}): Promise<void>;
/** Merge an imported search backup in one transaction with the current state. */
export declare function mergeSearchSettings(file: string, input: SearchSettingsData): Promise<SearchState>;
//# sourceMappingURL=policy-state.d.ts.map