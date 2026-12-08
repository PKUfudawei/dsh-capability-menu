import type { Context } from '@deepseek-ai/cordis';
import type { LocationConfig, McpInput, McpLocation, McpUpdateInput } from './location-types.ts';
/** Plugin name of the MCP bridge, as declared in patch rows. */
export declare const MCP_CLIENT_PLUGIN = "@deepseek-ai/dsh-mcp-client";
/** Patch-file operations for MCP server registrations. */
export declare class McpLocationStore {
    private readonly ctx;
    private readonly config;
    constructor(ctx: Context, config: LocationConfig);
    /** Every MCP server declared in the patch file, in file order. */
    listMcp(): Promise<McpLocation[]>;
    /** Declare a new MCP server row. Throws on invalid or duplicate input. */
    addMcp(input: McpInput): Promise<string>;
    /** Remove a declared MCP server. Returns false when the row is absent. */
    removeMcp(id: string): Promise<boolean>;
    /**
     * Replace a declared server's connection config. The row id (and therefore
     * `serverName`, which is baked into every `mcp__<serverName>__<tool>` tool
     * name, session history and permission rule) is never changed here.
     */
    updateMcp(id: string, input: McpUpdateInput): Promise<boolean>;
    private hasMcp;
}
//# sourceMappingURL=mcp-locations.d.ts.map