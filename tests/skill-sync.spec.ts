import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { CapabilityPolicyGateway } from '../src/server/remote.ts'
import type { CapabilityClassification } from '../src/policy.ts'
import type { PolicyEdit } from '../src/policy-defaults.ts'

function fixture() {
  const ctx = new Context()
  const modes: Record<string, Record<string, 'resident' | 'on-demand' | 'disabled'>> = {
    source: { A: 'resident', B: 'on-demand', C: 'disabled' }, one: { A: 'disabled', B: 'resident' }, two: { A: 'on-demand', B: 'disabled', C: 'resident' },
  }
  const write = vi.fn(async (batches: { preset: string; changes: PolicyEdit[] }[], validate?: () => Promise<void>) => {
    await validate?.()
    for (const row of batches) for (const change of row.changes) modes[row.preset][change.id] = change.tier!
  })
  ctx.provide('capabilityPolicy', { setModePolicies: write } as never)
  const gateway = new CapabilityPolicyGateway(ctx)
  vi.spyOn(gateway, 'classifyAll').mockImplementation(async preset => {
    if (!modes[preset!]) throw new Error('Unknown mode')
    return Object.entries(modes[preset!]).map(([id, tier]) => ({ id, name: id, kind: 'skill', class: tier, mandatory: false }) as CapabilityClassification)
  })
  return { gateway, modes, write }
}

describe('skill sync', () => {
  it('previews overwrites, skips unavailable skills and commits independent full effective tiers', async () => {
    const { gateway, modes, write } = fixture()
    const preview = await gateway.previewSkillSync('source', ['one', 'two'])
    expect(preview.targets[0].skipped).toEqual(['C'])
    expect(preview.targets[0].changes[0]).toEqual({ id: 'A', before: 'disabled', after: 'resident' })
    expect(preview.targets[1].counts).toEqual({ resident: 1, 'on-demand': 1, disabled: 1 })
    await gateway.syncSkills('source', ['one', 'two'], preview.revision)
    expect(write).toHaveBeenCalledTimes(1)
    expect(modes.two).toEqual(modes.source)
    expect(modes.one).toEqual({ A: 'resident', B: 'on-demand' })
    modes.two.A = 'disabled'
    expect(modes.source.A).toBe('resident')
    expect(modes.one.A).toBe('resident')
  })
  it('rejects a stale preview without writing any destination', async () => {
    const { gateway, modes, write } = fixture()
    const preview = await gateway.previewSkillSync('source', ['one', 'two'])
    modes.two.A = 'disabled'
    await expect(gateway.syncSkills('source', ['one', 'two'], preview.revision)).rejects.toThrow(/preview/)
    expect(write).not.toHaveBeenCalled()
    expect(modes.one.A).toBe('disabled')
    await expect(gateway.previewSkillSync('source', ['source'])).rejects.toThrow()
  })
  it('rechecks the preview after waiting for queued policy writes', async () => {
    const { gateway, modes, write } = fixture()
    const preview = await gateway.previewSkillSync('source', ['one'])
    write.mockImplementationOnce(async (_batches, validate) => {
      modes.source.A = 'disabled'
      await validate?.()
    })
    await expect(gateway.syncSkills('source', ['one'], preview.revision)).rejects.toThrow(/preview/)
    expect(modes.one).toEqual({ A: 'disabled', B: 'resident' })
  })
})
