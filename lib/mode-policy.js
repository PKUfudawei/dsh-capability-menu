/** Independent mode choices; publish updates only after the whole write succeeds. */
import { emptyState, editPolicies, readMenuState, writePolicyBatch } from "./policy-state.js";
import { assertMode, emptyChoices, validateChoices } from "./policy-types.js";
export async function createModePolicyStore(file, mandatory) {
    let state = file ? await readMenuState(file) : emptyState();
    let writing = Promise.resolve();
    return {
        choices(preset) {
            assertMode(preset);
            return Object.hasOwn(state.modes, preset) ? validateChoices(state.modes[preset].choices) : emptyChoices();
        },
        tier(preset, kind, id) {
            if (kind === 'tools' && mandatory.has(id))
                return 'resident';
            const choices = preset && Object.hasOwn(state.modes, preset) ? state.modes[preset].choices[kind] : undefined;
            return choices && Object.hasOwn(choices, id) ? choices[id] : 'resident';
        },
        async write(batches, validate) {
            // Validate every destination before queueing any persistence.
            editPolicies(emptyState(), batches);
            for (const { changes } of batches)
                for (const change of changes) {
                    if (change.kind === 'tools' && mandatory.has(change.id))
                        throw new Error('Meta tools must remain resident');
                }
            const write = writing.then(async () => {
                await validate?.();
                const next = file ? await writePolicyBatch(file, batches) : editPolicies(state, batches);
                state = next;
            });
            writing = write.catch(() => undefined);
            await write;
        },
    };
}
//# sourceMappingURL=mode-policy.js.map