import type { ReactElement } from 'react'
import type { KeyboardEvent } from 'react'
import { useCallback, useContext, useState } from 'react'
import { ADOPTABLE_SKILL_SOURCES, PROJECT_SKILL_SOURCES } from '../constants.ts'
import {
  CapabilityModeContext,
  IconTriangleRightFill,
  PolicyChoiceControl,
  sourceLabel,
  type CapabilityTier,
} from './capability-controls.tsx'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import type { CapabilityDiagnostics, CapabilityPolicyRemote, CapabilityRow, SkillFileEntry } from './catalog-client.ts'
import { unwrap } from './catalog-client.ts'
import { MarkdownFilePreview } from './MarkdownPreview.tsx'

/** One directory entry in a skill's file tree. */
export interface SkillTreeState {
  /** Open directories keyed by `skillId` then joined relPath. */
  open: Record<string, boolean>
  /** Cached directory listings: `${skillId}:${relPath}` → entries. */
  dirs: Record<string, SkillFileEntry[]>
}

export function projectRootForSkill(path: string): string {
  const marker = path.match(/^(.*)\/(?:\.dsh|\.agents)\/skills(?:\/.*)?$/)
  return marker?.[1] ?? path
}

export function SkillList(props: {
  skills: CapabilityRow[]
  diagnostics?: CapabilityDiagnostics | null
  remote: CapabilityPolicyRemote
  busy: boolean
  t: CapabilitySectionInjected['t']
  onCycle: (ids: readonly string[], kind: 'skill') => void
  /** Names registered under the skill root; only those show a 编辑 button. */
  editableSkills: ReadonlySet<string>
  onEditSkill: (name: string, source?: string) => void
  onAdoptSkill: (name: string) => void
  onEditSearch: (id: string) => void
}): ReactElement {
  const { skills, remote, busy, t, onCycle, editableSkills, onEditSkill, onAdoptSkill, onEditSearch } = props
  const modeName = useContext(CapabilityModeContext)!.modeName
  /** Skill id whose 纳入管理 is waiting for a confirmation click. */
  const [confirmAdopt, setConfirmAdopt] = useState<string | null>(null)
  const [openSkill, setOpenSkill] = useState<string | null>(null)
  const [tree, setTree] = useState<SkillTreeState>({ open: {}, dirs: {} })
  const [browseErrors, setBrowseErrors] = useState<Record<string, string>>({})
  const [unbrowseable, setUnbrowseable] = useState<Record<string, boolean>>({})
  const [preview, setPreview] = useState<{ id: string; relPath: string; content?: string; error?: string } | null>(null)

  const loadDirectory = useCallback(async (id: string, relPath: string) => {
    const key = `${id}:${relPath}`
    setBrowseErrors(prev => {
      const next = { ...prev }
      delete next[key]
      return next
    })
    setUnbrowseable(prev => ({ ...prev, [key]: false }))
    try {
      const entries = unwrap(await remote.listSkillDir(id, relPath), 'capabilityPolicy.listSkillDir')
      if (entries === undefined) setUnbrowseable(prev => ({ ...prev, [key]: true }))
      else setTree(prev => ({ ...prev, dirs: { ...prev.dirs, [key]: entries } }))
    } catch (error) {
      console.error('[capability-menu] listSkillDir failed:', error)
      setBrowseErrors(prev => ({ ...prev, [key]: String(error) }))
    }
  }, [remote])

  const toggleSkill = useCallback(
    async (id: string) => {
      if (openSkill === id) {
        setOpenSkill(null)
        return
      }
      setOpenSkill(id)
      const key = `${id}:`
      if (tree.dirs[key] === undefined) {
        await loadDirectory(id, '')
      }
    },
    [openSkill, loadDirectory, tree.dirs],
  )

  const toggleDir = useCallback(
    async (id: string, relPath: string) => {
      const openKey = `${id}:${relPath}`
      const nextOpen = !tree.open[openKey]
      setTree(prev => ({ ...prev, open: { ...prev.open, [openKey]: nextOpen } }))
      if (nextOpen) {
        const key = `${id}:${relPath}`
        if (tree.dirs[key] === undefined) {
          await loadDirectory(id, relPath)
        }
      }
    },
    [loadDirectory, tree.dirs, tree.open],
  )

  const openPreview = useCallback(
    async (id: string, relPath: string) => {
      setPreview({ id, relPath })
      try {
        const content = unwrap(await remote.readSkillFile(id, relPath), 'capabilityPolicy.readSkillFile')
        if (content === undefined) {
          setPreview({ id, relPath, error: t('notPreviewable') })
        } else {
          setPreview({ id, relPath, content })
        }
      } catch (error) {
        setPreview({ id, relPath, error: String(error) })
      }
    },
    [remote, t],
  )

  const renderEntries = (
    entries: SkillFileEntry[] | undefined,
    id: string,
    base: string,
  ): ReactElement[] | undefined => {
    if (entries === undefined) return undefined
    const indent = base.length === 0 ? 0 : base.split('/').length
    return entries.map(entry => {
      const relPath = base.length === 0 ? entry.name : `${base}/${entry.name}`
      if (entry.type === 'directory') {
        const openKey = `${id}:${relPath}`
        const open = tree.open[openKey] ?? false
        return (
          <div key={relPath}>
            <div
              className="mc-tree-row"
              role="button"
              tabIndex={0}
              onClick={() => void toggleDir(id, relPath)}
              onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  void toggleDir(id, relPath)
                }
              }}
            >
              <span className="mc-tree-indent" style={{ width: 8 + indent * 16 }} />
              <span className="mc-tree-icon">
                <IconTriangleRightFill size={10} className={`mc-chevron${open ? ' mc-chevron--open' : ''}`} />
              </span>
              <span className="mc-tree-name">{entry.name}/</span>
            </div>
            {open && (
              <div style={{ marginTop: 2 }}>
                {renderDirectory(id, relPath)}
              </div>
            )}
          </div>
        )
      }
      return (
        <div
          key={relPath}
          className="mc-tree-row mc-tree-file"
          role="button"
          tabIndex={0}
          title={relPath}
          onClick={() => void openPreview(id, relPath)}
          onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              void openPreview(id, relPath)
            }
          }}
        >
          <span className="mc-tree-indent" style={{ width: 8 + indent * 16 }} />
          <span className="mc-tree-name">{entry.name}</span>
        </div>
      )
    })
  }

  const renderDirectory = (id: string, relPath: string) => {
    const key = `${id}:${relPath}`
    if (browseErrors[key] !== undefined) return (
      <div className="mc-skill-browse-error" role="alert">
        <span>{t('skillBrowseFailed')}</span>
        <button type="button" className="mc-catalog-btn" onClick={() => void loadDirectory(id, relPath)}>
          {t('retry')}
        </button>
        <details><summary>{t('skillErrorDetails')}</summary>{browseErrors[key]}</details>
      </div>
    )
    if (unbrowseable[key]) return <p className="mc-skill-browse-note">{t('skillBrowseUnavailable')}</p>
    return renderEntries(tree.dirs[key], id, relPath) ?? <div className="mc-tree-row">…</div>
  }

  /** The row the 纳入管理 confirmation is for, so the dialog can name it and
      show the directory the click will link. */
  const confirmAdoptRow = confirmAdopt === null ? undefined : skills.find(row => row.id === confirmAdopt)

  return (
    <>
      {skills.map(skill => {
        const open = openSkill === skill.id
        return (
          <div key={skill.id} className="mc-skill">
            <div
              className="mc-skill-row"
              role="button"
              tabIndex={0}
              aria-expanded={open}
              onClick={() => void toggleSkill(skill.id)}
              onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  void toggleSkill(skill.id)
                }
              }}
            >
              <IconTriangleRightFill size={12} className={`mc-chevron${open ? ' mc-chevron--open' : ''}`} />
              <span
                className="mc-skill-name"
                title={t('policySourceLabel', { source: skill.policySource ?? 'global' })}
              >
                {skill.name}
              </span>
              {PROJECT_SKILL_SOURCES.has(skill.source ?? '') && skill.path !== undefined && (
                <span className="mc-source" title={skill.path}>
                  {t('projectRootLabel', { path: projectRootForSkill(skill.path) })}
                </span>
              )}
              <span className="mc-skill-meta">
                {skill.mandatory && <span className="mc-tag">{t('mandatory')}</span>}
                {skill.class === 'on-demand' && (
                  <button
                    type="button"
                    className="mc-count mc-count--action"
                    title={t('editSearchMetadata')}
                    onClick={(e: { stopPropagation(): void }) => {
                      e.stopPropagation()
                      onEditSearch(skill.id)
                    }}
                  >
                    {t('searchMetadataButton')}
                  </button>
                )}
                <PolicyChoiceControl
                  id={skill.id} kind="skills" source={skill.policySource}
                  tier={skill.class as CapabilityTier}
                  disabled={busy || skill.mandatory}
                  onCycle={() => onCycle([skill.id], 'skill')}
                />
                {/* A skill with no manageable entry cannot be repointed, so it
                    gets no 编辑 button. Each such row shows either the action it
                    can take (adopt) or the reason it has none (where it came
                    from) — never both, which would say the same thing twice.
                    A skill shipped by an agent preset is never adoptable: 纳入管理
                    links it into the user root, i.e. makes it global for every
                    session, which is the opposite of what a preset skill is for
                    (it is visible only to sessions that mount that preset). */}
                {!editableSkills.has(skill.id) &&
                  (skill.preset !== undefined ? (
                    <span className="mc-source" title={t('skillFromPresetHint', { preset: modeName(skill.preset) })}>
                      {t('skillFromPreset', { preset: modeName(skill.preset) })}
                    </span>
                  ) : ADOPTABLE_SKILL_SOURCES.has(skill.source ?? '') ? (
                    /* The confirmation is a dialog, not an inline strip: a row
                         has no room for a sentence, and pushing one in there
                         pushed the buttons themselves out of view. */
                    <button
                      type="button"
                      className="mc-count mc-count--action"
                      disabled={busy}
                      title={t('adoptSkillHint')}
                      onClick={(e: { stopPropagation(): void }) => {
                        e.stopPropagation()
                        setConfirmAdopt(skill.id)
                      }}
                    >
                      {t('adoptSkill')}
                    </button>
                  ) : (
                    <span
                      className="mc-source"
                      title={t(skill.source === 'bundled' ? 'sourceBundledHint' : 'skillSourceHint')}
                    >
                      {t('skillSource', { source: sourceLabel(skill.source, t) })}
                    </span>
                  ))}
                {editableSkills.has(skill.id) && (
                  <button
                    type="button"
                    className="mc-count mc-count--action"
                    disabled={busy}
                    onClick={(e: { stopPropagation(): void }) => {
                      e.stopPropagation()
                      onEditSkill(skill.id, skill.source)
                    }}
                  >
                    {t('edit')}
                  </button>
                )}
              </span>
            </div>
            {open && (
              <div className="mc-skill-body">
                {props.diagnostics?.shadowedSkills.filter(item => item.name === skill.id).map((item, index) => (
                  <p className="mc-skill-browse-note" key={`shadowed:${index}`}>
                    {t('diagnosticShadowed', { name: item.name, winner: item.selectedFrom, hidden: item.shadowedFrom })}
                  </p>
                ))}
                {props.diagnostics?.undocumentedSkills.filter(item => item.name === skill.id).map(item => (
                  <p className="mc-skill-browse-note" key="description">
                    {t('diagnosticUndocumented', { name: item.name, summary: item.summary })}
                  </p>
                ))}
                <div className="mc-tree">
                  {renderDirectory(skill.id, '')}
                </div>
              </div>
            )}
          </div>
        )
      })}
      {confirmAdopt !== null && (
        <div className="mc-preview-mask" onClick={() => setConfirmAdopt(null)}>
          <div className="mc-preview mc-confirm-dialog" onClick={e => e.stopPropagation()}>
            <div className="mc-preview-head">
              <span className="mc-preview-title">
                {t('adoptSkillTitle', { name: confirmAdoptRow?.name ?? confirmAdopt })}
              </span>
              <button type="button" className="mc-preview-close" onClick={() => setConfirmAdopt(null)}>
                {t('previewClose')}
              </button>
            </div>
            <div className="mc-confirm-body">
              <p>{t('adoptSkillHint')}</p>
              {/* The row gave its 来源 slot to the 纳入管理 button, so the
                  directory is named here instead — the click needs a target. */}
              {confirmAdoptRow !== undefined && (
                <p className="mc-confirm-path">
                  {t('skillSource', { source: confirmAdoptRow.path ?? sourceLabel(confirmAdoptRow.source, t) })}
                </p>
              )}
              <div className="mc-confirm-actions">
                <button
                  type="button"
                  className="mc-catalog-btn"
                  onClick={() => {
                    const id = confirmAdopt
                    setConfirmAdopt(null)
                    onAdoptSkill(id)
                  }}
                >
                  {t('adoptSkill')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {preview !== null && (
        <div className="mc-preview-mask" onClick={() => setPreview(null)}>
          <div className="mc-preview" onClick={e => e.stopPropagation()}>
            <div className="mc-preview-head">
              <span className="mc-preview-title">{preview.relPath}</span>
              <button type="button" className="mc-preview-close" onClick={() => setPreview(null)}>
                {t('previewClose')}
              </button>
            </div>
            {preview.content !== undefined ? (
              <div className="mc-preview-body">
                {/\.md$/i.test(preview.relPath) ? (
                  <MarkdownFilePreview text={preview.content} t={t} />
                ) : (
                  <pre className="mc-preview-plain">{preview.content}</pre>
                )}
              </div>
            ) : (
              <div className="mc-preview-hint">{preview.error ?? '…'}</div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
