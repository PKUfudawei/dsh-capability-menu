/** Independent mode choices; publish updates only after the whole write succeeds. */
import { emptyState, editPolicies, readMenuState, writePolicyBatch } from './policy-state.ts'
import { assertMode, emptyChoices, validateChoices, type PolicyBatch, type PolicyKind } from './policy-types.ts'

export async function createModePolicyStore(file: string, mandatory: ReadonlySet<string>) {
  let state = file ? await readMenuState(file) : emptyState()
  let writing: Promise<void> = Promise.resolve()
  return {
    choices(preset: string) {
      assertMode(preset)
      return Object.hasOwn(state.modes, preset) ? validateChoices(state.modes[preset]!.choices) : emptyChoices()
    },
    tier(preset: string | undefined, kind: PolicyKind, id: string) {
      if (kind === 'tools' && mandatory.has(id)) return 'resident' as const
      const choices = preset && Object.hasOwn(state.modes, preset) ? state.modes[preset]!.choices[kind] : undefined
      return choices && Object.hasOwn(choices, id) ? choices[id]! : 'resident' as const
    },
    async write(batches: PolicyBatch[], validate?: () => Promise<void>) {
      // Validate every destination before queueing any persistence.
      editPolicies(emptyState(), batches)
      for (const { changes } of batches) for (const change of changes) {
        if (change.kind === 'tools' && mandatory.has(change.id)) throw new Error('Meta tools must remain resident')
      }
      const write = writing.then(async () => {
        await validate?.()
        const next = file ? await writePolicyBatch(file, batches) : editPolicies(state, batches)
        state = next
      })
      writing = write.catch(() => undefined)
      await write
    },
  }
}
