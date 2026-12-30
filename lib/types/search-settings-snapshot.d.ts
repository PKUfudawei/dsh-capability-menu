/** Portable backup of the global search description settings. */
export declare const SEARCH_SETTINGS_SCHEMA = "dsh-capability-menu/search-settings";
export declare const SEARCH_SETTINGS_VERSION = 1;
export declare const SEARCH_SETTINGS_MAX_CHARS: number;
export declare const SEARCH_SETTINGS_MAX_ENTRIES = 4096;
export interface SearchSettingsData {
    summaryMaxChars: number;
    descriptions: Record<string, string>;
}
export interface SearchSettingsSnapshot extends SearchSettingsData {
    schema: typeof SEARCH_SETTINGS_SCHEMA;
    version: typeof SEARCH_SETTINGS_VERSION;
}
export declare class SearchSettingsSnapshotError extends Error {
    readonly code: string;
    readonly detail: string;
    constructor(code: string, detail: string);
}
/** Validate both browser input and the host's RPC payload. */
export declare function validateSearchSettings(value: unknown): SearchSettingsData;
export declare function createSearchSettingsSnapshot(value: SearchSettingsData): SearchSettingsSnapshot;
export declare function serializeSearchSettingsSnapshot(value: SearchSettingsSnapshot): string;
export declare function parseSearchSettingsSnapshot(text: string): SearchSettingsSnapshot;
//# sourceMappingURL=search-settings-snapshot.d.ts.map