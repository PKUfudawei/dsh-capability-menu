import { addEntry, mutatePatch, readEntries, removeEntry, setEntryConfig } from "./patch-file.js";
/** Plugin name of the MCP bridge, as declared in patch rows. */
export const MCP_CLIENT_PLUGIN = '@deepseek-ai/dsh-mcp-client';
/** `serverName` must match `[A-Za-z0-9_-]{1,32}` and be unique per scope. */
const SERVER_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;
/** Build the `config:` block of a `dsh-mcp-client` row. */
function mcpConfig(input) {
    const config = {
        serverName: input.serverName.trim(),
        transport: input.transport,
    };
    if (input.transport === 'stdio') {
        config['command'] = (input.command ?? '').trim();
        if (input.args !== undefined && input.args.length > 0)
            config['args'] = [...input.args];
        if (input.env !== undefined && Object.keys(input.env).length > 0)
            config['env'] = { ...input.env };
        if (input.cwd !== undefined && input.cwd.trim().length > 0)
            config['cwd'] = input.cwd.trim();
    }
    else {
        config['url'] = (input.url ?? '').trim();
        if (input.headers !== undefined && Object.keys(input.headers).length > 0)
            config['headers'] = { ...input.headers };
    }
    // Only write a timeout when explicitly set, so an unset field keeps falling
    // back to the `dsh-mcp-client` default instead of pinning today's value.
    if (input.toolCallTimeoutMs !== undefined && Number.isFinite(input.toolCallTimeoutMs)) {
        config['toolCallTimeoutMs'] = input.toolCallTimeoutMs;
    }
    return config;
}
/** Narrow an unknown config value to a string→string map, or undefined. */
function stringRecord(value) {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        return undefined;
    const out = {};
    for (const [key, item] of Object.entries(value)) {
        if (typeof item === 'string')
            out[key] = item;
    }
    return Object.keys(out).length > 0 ? out : undefined;
}
/** Patch-file operations for MCP server registrations. */
export class McpLocationStore {
    ctx;
    config;
    constructor(ctx, config) {
        this.ctx = ctx;
        this.config = config;
    }
    // --- MCP servers -------------------------------------------------------
    /** Every MCP server declared in the patch file, in file order. */
    async listMcp() {
        const entries = await readEntries(this.config.patchFile).catch((error) => {
            this.ctx.logger.warn(`capability-locations: cannot read ${this.config.patchFile}: ${String(error)}`);
            return [];
        });
        const rows = [];
        for (const entry of entries) {
            if (entry.name !== MCP_CLIENT_PLUGIN)
                continue;
            const config = entry.config ?? {};
            const serverName = config['serverName'];
            if (typeof serverName !== 'string')
                continue;
            const transport = config['transport'] === 'stdio' ? 'stdio' : 'streamable-http';
            const command = typeof config['command'] === 'string' ? config['command'] : undefined;
            const args = Array.isArray(config['args'])
                ? config['args'].filter((arg) => typeof arg === 'string')
                : undefined;
            const url = typeof config['url'] === 'string' ? config['url'] : undefined;
            const cwd = typeof config['cwd'] === 'string' ? config['cwd'] : undefined;
            const env = stringRecord(config['env']);
            const headers = stringRecord(config['headers']);
            const timeout = typeof config['toolCallTimeoutMs'] === 'number' ? config['toolCallTimeoutMs'] : undefined;
            rows.push({
                id: entry.id,
                serverName,
                transport,
                disabled: entry.disabled === true,
                ...(command !== undefined ? { command } : {}),
                ...(args !== undefined && args.length > 0 ? { args } : {}),
                ...(url !== undefined ? { url } : {}),
                ...(cwd !== undefined ? { cwd } : {}),
                ...(env !== undefined ? { env } : {}),
                ...(headers !== undefined ? { headers } : {}),
                ...(timeout !== undefined ? { toolCallTimeoutMs: timeout } : {}),
            });
        }
        return rows;
    }
    /** Declare a new MCP server row. Throws on invalid or duplicate input. */
    async addMcp(input) {
        const serverName = input.serverName.trim();
        if (!SERVER_NAME_RE.test(serverName)) {
            throw new Error(`serverName 必须匹配 [A-Za-z0-9_-]{1,32}：${serverName}`);
        }
        if (input.transport === 'stdio' && (input.command ?? '').trim().length === 0) {
            throw new Error('stdio 传输必须提供 command');
        }
        if (input.transport === 'streamable-http' && (input.url ?? '').trim().length === 0) {
            throw new Error('streamable-http 传输必须提供 url');
        }
        // Duplicate `serverName` fails at mount time with a reservation error, so
        // reject it here where the user can still fix the form.
        const rows = await this.listMcp();
        if (rows.some(row => row.serverName === serverName)) {
            throw new Error(`serverName 已被占用：${serverName}`);
        }
        const id = `mcp-${serverName}`;
        if (rows.some(row => row.id === id)) {
            throw new Error(`条目 id 已存在：${id}`);
        }
        const written = await mutatePatch(this.config.patchFile, doc => {
            addEntry(doc, { id, name: MCP_CLIENT_PLUGIN, config: mcpConfig(input) });
            return true;
        });
        if (written)
            this.ctx.logger.info(`capability-locations: registered MCP server "${serverName}"`);
        return id;
    }
    /** Remove a declared MCP server. Returns false when the row is absent. */
    async removeMcp(id) {
        const known = await this.hasMcp(id);
        if (!known)
            return false;
        const written = await mutatePatch(this.config.patchFile, doc => removeEntry(doc, id));
        if (written)
            this.ctx.logger.info(`capability-locations: removed MCP row "${id}"`);
        return written;
    }
    /**
     * Replace a declared server's connection config. The row id (and therefore
     * `serverName`, which is baked into every `mcp__<serverName>__<tool>` tool
     * name, session history and permission rule) is never changed here.
     */
    async updateMcp(id, input) {
        const rows = await this.listMcp();
        const existing = rows.find(row => row.id === id);
        if (existing === undefined)
            return false;
        if (input.transport === 'stdio' && (input.command ?? '').trim().length === 0) {
            throw new Error('stdio 传输必须提供 command');
        }
        if (input.transport === 'streamable-http' && (input.url ?? '').trim().length === 0) {
            throw new Error('streamable-http 传输必须提供 url');
        }
        const written = await mutatePatch(this.config.patchFile, doc => setEntryConfig(doc, id, 
        // Keep the existing serverName: it is the row's identity.
        mcpConfig({ ...input, serverName: existing.serverName })));
        if (written)
            this.ctx.logger.info(`capability-locations: updated MCP server "${existing.serverName}"`);
        return written;
    }
    async hasMcp(id) {
        const rows = await this.listMcp();
        return rows.some(row => row.id === id);
    }
}
//# sourceMappingURL=mcp-locations.js.map