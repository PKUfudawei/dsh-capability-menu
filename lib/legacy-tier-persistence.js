import { writeTierState } from "./policy-state.js";
/** The three classes, in the order the effective rule lists use. */
const TIER_KEYS = ['resident', 'on-demand', 'disabled'];
/** One set config's three lists as writable arrays (non-string entries dropped). */
const tierLists = (set) => {
    const record = set !== null && typeof set === 'object' && !Array.isArray(set) ? set : {};
    const lists = { resident: [], 'on-demand': [], disabled: [] };
    for (const tier of TIER_KEYS) {
        const raw = record[tier];
        lists[tier] = Array.isArray(raw) ? raw.filter((entry) => typeof entry === 'string') : [];
    }
    return lists;
};
/** `name → class` for one set config, so two views can be compared per id. */
const classByName = (set) => {
    const map = new Map();
    const lists = tierLists(set);
    for (const tier of TIER_KEYS) {
        for (const name of lists[tier])
            map.set(name, tier);
    }
    return map;
};
/** Record the ids whose class differs between two set configs. */
const recordMoves = (previousSet, nextSet, moves) => {
    const previous = classByName(previousSet);
    for (const [name, tier] of classByName(nextSet)) {
        if (previous.get(name) !== tier)
            moves.set(name, tier);
    }
};
/** Apply `id → class` moves to one set's own lists, leaving other entries alone. */
export const applyTierMoves = (set, moves) => {
    const lists = tierLists(set);
    for (const [name, tier] of moves) {
        for (const key of TIER_KEYS)
            lists[key] = lists[key].filter(entry => entry !== name);
        lists[tier] = [...lists[tier], name];
    }
    return lists;
};
export function createLegacyTierPersistence(ctx, stateFile, persistDebounceMs) {
    /** UI tier moves are kept outside the watched patch while patch rules remain the base. */
    let persistTimer;
    /**
     * Tier moves this instance made, per capability kind: id → the class the
     * operator put it in. Persisting merges only these moves into the latest
     * state file, leaving other changes alone.
     *
     * Writing the whole in-memory rule set would lose edits by another instance.
     */
    const movedTiers = {
        tool: new Map(),
        skill: new Map(),
    };
    /** Serialize writes so a later click cannot race an earlier state rewrite. */
    let persistInFlight = Promise.resolve();
    /** Write validated moves into the state file, when they differ from disk. */
    const writeTiers = async () => {
        if (stateFile.length === 0)
            return;
        const toolMoves = new Map(movedTiers.tool);
        const skillMoves = new Map(movedTiers.skill);
        try {
            const written = await writeTierState(stateFile, { tool: toolMoves, skill: skillMoves });
            // A no-op means another writer already landed these moves. Retire only
            // the snapshot just handled: a click made during the disk write stays
            // queued for the next serialized write.
            for (const [name, tier] of toolMoves)
                if (movedTiers.tool.get(name) === tier)
                    movedTiers.tool.delete(name);
            for (const [name, tier] of skillMoves)
                if (movedTiers.skill.get(name) === tier)
                    movedTiers.skill.delete(name);
            if (written)
                ctx.logger.info(`capability-policy: persisted tier rules to ${stateFile}`);
        }
        catch (error) {
            ctx.logger.warn(`capability-policy: cannot persist tier rules to ${stateFile}: ${String(error)}`);
        }
    };
    const persistTiers = () => {
        persistInFlight = persistInFlight.then(writeTiers);
        return persistInFlight;
    };
    const schedulePersistTiers = () => {
        if (stateFile.length === 0)
            return;
        if (persistTimer !== undefined)
            clearTimeout(persistTimer);
        persistTimer = setTimeout(() => {
            persistTimer = undefined;
            void persistTiers();
        }, persistDebounceMs);
    };
    // Flush a pending write on teardown, including when an unrelated patch edit
    // reloads the plugin. Cordis awaits the disposer before mounting its successor.
    ctx.effect(() => async () => {
        if (persistTimer !== undefined) {
            clearTimeout(persistTimer);
            persistTimer = undefined;
            await persistTiers();
        }
        else
            await persistInFlight;
        if (movedTiers.tool.size > 0 || movedTiers.skill.size > 0)
            await persistTiers();
    }, 'capability-menu-policy: flush tier persistence');
    return {
        recordChanges(previous, next) {
            recordMoves(previous.tools, next.tools, movedTiers.tool);
            recordMoves(previous.skills, next.skills, movedTiers.skill);
            schedulePersistTiers();
        },
    };
}
//# sourceMappingURL=legacy-tier-persistence.js.map