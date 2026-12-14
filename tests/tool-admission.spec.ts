import { expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { installToolAdmission, getUnfilteredToolSchemas } from '../src/tool-admission.ts'

it.each([0, 1])('keeps the remaining policy and full catalog when disposing mount %i first', first => {
  const read = () => [{ name: 'a' }, { name: 'b' }, { name: 'broken' }]
  const dispose: (() => void)[] = []
  const ctx = {
    tools: { getAll: read }, logger: { warn: vi.fn() },
    effect: (start: () => () => void) => dispose.push(start()),
  } as unknown as Context
  const agent = { id: 'current' } as Agent
  for (const allowed of ['a', 'b']) installToolAdmission(ctx, name => {
    if (name === 'broken') throw Error('no policy')
    return name === allowed
  })
  expect(ctx.tools.getAll(agent)).toEqual([{ name: 'b' }])
  dispose[first]()
  expect(ctx.tools.getAll(agent)).toEqual([{ name: first ? 'a' : 'b' }])
  expect(getUnfilteredToolSchemas(ctx.tools, agent)).toEqual(read())
  expect(ctx.tools.getAll()).toEqual(read())
  dispose[1 - first]()
  expect(ctx.tools.getAll).toBe(read)
})
