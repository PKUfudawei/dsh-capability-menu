import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import { CapabilityPolicyGateway } from '../src/server/remote.ts'
import { TYPERT_REMOTE } from '../src/client/remote.ts'
import { SHARED_POLICY } from '../src/policy-defaults.ts'
import type { SkillLocation } from '../src/locations.ts'
import type { CapabilityPolicyService } from '../src/policy.ts'
import type { CapabilityService } from '../src/registry.ts'

/** A skill directory with a manifest declaring `declared`, at `skillDir`. */
async function writeSkillDir(skillDir: string, declared: string): Promise<string> {
  await mkdir(skillDir, { recursive: true })
  await writeFile(join(skillDir, 'SKILL.md'), `---\nname: ${declared}\ndescription: d\n---\n\nBody.\n`)
  return skillDir
}

/** A user-root row as the location manager reports it; no disk behind it. */
function userEntry(entryDir: string, name: string, declared: string): SkillLocation {
  return {
    name,
    skillName: declared,
    path: join(entryDir, name),
    linked: true,
    valid: true,
    root: 'user',
    entryDir,
    target: `/outside/${name}`,
  }
}

/**
 * A gateway over stubbed siblings. `listSkillLocations` joins the location
 * manager's own rows with the skills dsh indexed under a project root, so those
 * two services are the whole input — booting the real catalog would only add
 * noise to a question about which rows come back.
 */
function gateway(
  userRows: readonly SkillLocation[],
  indexed: ReadonlyArray<{ name: string; skillDir: string; source?: string }>,
): CapabilityPolicyGateway {
  const ctx = new Context()
  ctx.provide('capabilityPolicy', {
    listSkillLocations: async () => [...userRows],
  } as unknown as CapabilityPolicyService)
  ctx.provide('capability', {
    skillDirs: () => indexed,
  } as unknown as CapabilityService)
  return new CapabilityPolicyGateway(ctx)
}

describe('server gateway · @Remote wiring', () => {
  it('queries preset inventory through a mounted gateway with enforced injection', async () => {
    const ctx = new Context()
    const scope = {} as never
    let released = 0
    const rows = [
      { id: 'bash', kind: 'tool', name: 'bash', class: 'resident', mandatory: false },
      { id: 'writing', kind: 'skill', name: 'writing', class: 'on-demand', mandatory: false },
      { id: 'other-preset', kind: 'skill', name: 'other-preset', class: 'resident', mandatory: false },
    ]
    // Sibling fibers match the host topology. Root provisions would be
    // inherited and would conceal a missing static inject declaration.
    await ctx.plugin({ apply(ctx: Context) {
    ctx.provide('capabilityPolicy', { classifyAll: () => rows } as never)
    ctx.provide('capability', {} as never)
    // 0.3.0-rc.1 removed `tools.schemas()`; the gateway now reads the registry's
    // `getAll()` (through `getUnfilteredToolSchemas`), so the stub answers that.
    ctx.provide('tools', { getAll: (view?: unknown) => { expect(view).toBe(scope); return [{ name: 'bash' }] } } as never)
    ctx.provide('skills', { list: async (options: { scope: unknown }) => {
      expect(options.scope).toBe(scope)
      return [{ name: 'writing', source: 'bundled', resourceBase: { kind: 'directory', path: '/preset/writing' } }]
    } } as never)
    ctx.provide('agentPresets', { acquireScope: async (id: string) => {
      expect(id).toBe('cordis')
      return { key: scope, [Symbol.asyncDispose]: async () => { released++ } }
    } } as never)
    } })
    await ctx.plugin(CapabilityPolicyGateway)
    let result: Awaited<ReturnType<CapabilityPolicyGateway['classifyAll']>> = []
    await ctx.plugin({
      inject: ['capabilityPolicyGateway'],
      async apply(consumer: Context) {
        const mounted = consumer.get('capabilityPolicyGateway') as CapabilityPolicyGateway
        result = await mounted.classifyAll('cordis')
      },
    })
    expect(result.map(row => row.id)).toEqual(['bash', 'writing'])
    expect(result[1].path).toBe('/preset/writing')
    expect(released).toBe(1)
  })

  it('registers one Remote method per decorated method in the source', async () => {
    // Guards the transform itself. The class constructs either way, so if the
    // test pipeline ever stopped applying the standard (TC39) decorators
    // `@Remote` is written against, every method would silently stop being
    // exported over Typert and no behavioural test would notice.
    const source = await readFile(new URL('../src/server/remote.ts', import.meta.url), 'utf8')
    // `@Remote` in either form — bound directly or called as a factory — but not
    // the unrelated `@RemoteScope`, which this count must not absorb.
    const decorated = source.match(/^\s*@Remote(?![\w$])/gm) ?? []
    expect(decorated.length).toBeGreaterThan(0)
    expect(remoteMethods(gateway([], [])).map(marker => marker.method)).toHaveLength(decorated.length)
  })

  it('mirrors every Remote method into the client contribution', async () => {
    // `src/client/remote.ts` is hand-maintained (it mirrors what the Typert
    // generator would emit), so a method added to the Host class without its
    // descriptor would be registered on the wire and still invisible to the
    // browser. Derive both sides instead of listing names twice.
    const source = await readFile(new URL('../src/server/remote.ts', import.meta.url), 'utf8')
    const decorated = [...source.matchAll(/^\s*@Remote\(['"]([^'"]+)['"]\)/gm)].map(m => m[1])
    const mirrored = TYPERT_REMOTE.descriptors.map(descriptor => descriptor.method)
    expect(decorated.length).toBeGreaterThan(0)
    expect([...mirrored].sort()).toEqual([...decorated].sort())
  })
})

describe('server gateway · catalogVersion', () => {
  it('passes the registry version through to the browser', () => {
    // One number instead of the whole row list: the page polls this to notice
    // changes nothing on the wire announces.
    const ctx = new Context()
    ctx.provide('capability', { version: () => 42 } as unknown as CapabilityService)
    ctx.provide('capabilityPolicy', {} as unknown as CapabilityPolicyService)
    expect(new CapabilityPolicyGateway(ctx).catalogVersion()).toBe(42)
  })
})

describe('server gateway · on-demand search view', () => {
  it('shows the live search summary for On-demand items only', async () => {
    const ctx = new Context()
    const rows = [
      { id: 'mcp__km__search', kind: 'tool' as const, summary: 'Find current documents', server: 'km' },
      { id: 'mcp__gh__create', kind: 'tool' as const, summary: 'Create an issue', server: 'gh' },
      { id: 'hidden-skill', kind: 'skill' as const, summary: 'Hidden' },
    ]
    ctx.provide('capability', {
      search: () => rows,
      summaryMaxChars: () => 320,
      searchSettingsEnabled: () => true,
    } as unknown as CapabilityService)
    ctx.provide('capabilityPolicy', {
      classifyAll: () => rows.map(row => ({ ...row, class: row.id === 'mcp__km__search' ? 'on-demand' : row.id === 'hidden-skill' ? 'disabled' : 'resident' })),
      metaTools: () => new Set(['meta_search', 'meta_invoke']),
      classifyCapability: (id: string) => id === 'mcp__km__search' ? 'on-demand'
        : id === 'hidden-skill' ? 'disabled' : 'resident',
    } as unknown as CapabilityPolicyService)

    const docs = await new CapabilityPolicyGateway(ctx).getCatalogDocs()
    expect(docs.onDemand).toEqual([rows[0]])
    expect(docs.summaryMaxChars).toBe(320)
    expect(docs.policyYaml).toContain('mcp__km__search: on-demand')
    expect(docs.policyYaml).not.toContain('overrides:')
  })
})

describe('server gateway · adoptSkillLocation', () => {
  /**
   * A gateway whose catalog knows one skill. The adopt path reads the record's
   * source label and, for preset skills, its preset id; the location manager is
   * a tripwire, because every refusal must happen before anything is linked.
   */
  function adoptGateway(record: unknown): CapabilityPolicyGateway {
    const ctx = new Context()
    ctx.provide('capability', {
      get: (id: string, kind?: string) => kind === 'skill' && id === 'preset-skill' ? record : undefined,
    } as unknown as CapabilityService)
    ctx.provide('capabilityPolicy', {
      addSkillLocation: async () => {
        throw new Error('addSkillLocation must not run for a skill it refuses')
      },
    } as unknown as CapabilityPolicyService)
    return new CapabilityPolicyGateway(ctx)
  }

  it('refuses to adopt a skill that ships with an agent preset', async () => {
    // A preset's own skills are labelled `custom` just like a user's
    // customSkillDirs entry, so the source label alone would let this through —
    // and adopting would link a preset asset into the global skill root, making
    // it apply to every session. That is the outcome issue #3 reports.
    const gateway = adoptGateway({
      origin: { provider: 'filesystem', source: 'custom', preset: 'cordis', path: '/presets/cordis/skills/preset-skill' },
    })

    await expect(gateway.adoptSkillLocation('preset-skill')).rejects.toThrow(/由模式 cordis 提供/)
  })

  it('returns an existing user-root link when an adopt click is repeated', async () => {
    const ctx = new Context()
    ctx.provide('capability', {
      get: () => ({ origin: { source: 'user-dsh', path: '/root/.dsh/skills/frontend-slides' } }),
    } as unknown as CapabilityService)
    ctx.provide('capabilityPolicy', {
      listSkillLocations: async () => [{
        name: 'frontend-slides', skillName: 'frontend-slides', root: 'user',
        path: '/root/.dsh/skills/frontend-slides',
      }],
      addSkillLocation: async () => { throw new Error('must not add a second link') },
    } as unknown as CapabilityPolicyService)

    await expect(new CapabilityPolicyGateway(ctx).adoptSkillLocation('frontend-slides'))
      .resolves.toBe('/root/.dsh/skills/frontend-slides')
  })
})

describe('server gateway · listSkillLocations', () => {
  it('lists a project skill whose directory name differs from the name it declares', async () => {
    const project = await mkdtemp(join(tmpdir(), 'dsh-gateway-'))
    // dsh keys a skill by the name in its own SKILL.md; the directory under the
    // project's skill root need not share it.
    const skillDir = await writeSkillDir(join(project, '.dsh/skills/dir-name'), 'inner-name')

    const rows = await gateway([], [{ name: 'inner-name', skillDir, source: 'project-dsh' }]).listSkillLocations()

    // Addressing the entry by its declared name looked for a directory that does
    // not exist, and the row was dropped without a word — the skill could not be
    // edited or removed from the panel at all.
    expect(rows).toHaveLength(1)
    // Both names survive, because they answer different questions: `name`
    // addresses the entry on disk, `skillName` is what the panel's row is keyed by.
    expect(rows[0]).toMatchObject({ name: 'dir-name', skillName: 'inner-name', root: 'project' })
  })

  it('adds the project root to the user root and ignores roots it does not manage', async () => {
    const project = await mkdtemp(join(tmpdir(), 'dsh-gateway-'))
    const skillDir = await writeSkillDir(join(project, '.dsh/skills/project-skill'), 'project-skill')

    const rows = await gateway(
      [userEntry('/root/.dsh/skills', 'dir-name', 'inner-name')],
      [
        { name: 'project-skill', skillDir, source: 'project-dsh' },
        // A user-level root: the location manager already reports it, so the
        // index must not add a second row for the same skill.
        { name: 'double', skillDir: '/root/.agents/skills/double', source: 'user-agents' },
      ],
    ).listSkillLocations()

    expect(rows.map(row => row.name)).toEqual(['dir-name', 'project-skill'])
    expect(rows.find(row => row.name === 'dir-name')?.root).toBe('user')
    expect(rows.find(row => row.name === 'project-skill')?.root).toBe('project')
  })
})

describe('server gateway · getPolicyChoices', () => {
  function exportGateway(overrides: Record<string, unknown>) {
    const events: string[] = []
    const getOverrides = vi.fn((preset: string) => {
      events.push(`getOverrides:${preset}`)
      return overrides
    })
    const ctx = new Context()
    ctx.provide('capabilityPolicy', {
      ready: async () => { events.push('ready') },
      getOverrides,
    } as unknown as CapabilityPolicyService)
    return { gateway: new CapabilityPolicyGateway(ctx), events, getOverrides }
  }

  it('waits for the policy to settle and returns only explicit tool and skill tiers', async () => {
    // `servers` is part of the stored overrides but not of a portable snapshot,
    // so the read-only export view must leave it out.
    const { gateway: exportView, events } = exportGateway({
      tools: { bash: 'on-demand', 'mcp__gh__create': 'resident' },
      skills: { writing: 'disabled' },
      servers: { gh: 'disabled' },
    })
    const choices = await exportView.getPolicyChoices('cordis')
    expect(events).toEqual(['ready', 'getOverrides:cordis'])
    expect(choices).toEqual({
      tools: { bash: 'on-demand', 'mcp__gh__create': 'resident' },
      skills: { writing: 'disabled' },
    })
    expect(Object.keys(choices).sort()).toEqual(['skills', 'tools'])
    expect(choices).not.toHaveProperty('servers')
  })

  it('refuses the shared policy and blank modes without reading overrides', async () => {
    const { gateway: exportView, getOverrides } = exportGateway({ tools: {}, skills: {} })
    for (const mode of ['', '   ', SHARED_POLICY]) {
      await expect(exportView.getPolicyChoices(mode)).rejects.toThrow(/An individual mode is required/)
    }
    expect(getOverrides).not.toHaveBeenCalled()
  })

  it('copies the maps so callers cannot mutate the live policy', async () => {
    const tools = { bash: 'resident' as const }
    const { gateway: exportView } = exportGateway({ tools, skills: {} })
    const choices = await exportView.getPolicyChoices('cordis')
    choices.tools.bash = 'disabled'
    expect(tools.bash).toBe('resident')
  })
})
