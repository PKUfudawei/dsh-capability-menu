import type { ReactElement } from 'react'
import * as ClientUiPrimitives from '@deepseek-ai/dsh-client-ui-primitives'
import { useCallback, useContext, useEffect, useState } from 'react'
import { PROJECT_SKILL_SOURCES } from '../constants.ts'
import {
  CAPABILITY_TIERS,
  CapabilityModeContext,
  PLUGIN_TITLE,
  PLUGIN_VERSION,
  TIER_LABEL_KEYS,
  sourceLabel,
} from './capability-controls.tsx'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import type {
  CapabilityPolicyRemote,
  CapabilitySnapshot,
  McpLocation,
  SearchMetadata,
  SkillLocation,
  ToolDetail,
} from './catalog-client.ts'
import { unwrap } from './catalog-client.ts'
import { CatalogDocsDialog, useCatalogDocs } from './CatalogDocsDialog.tsx'
import { LocationModal } from './LocationModal.tsx'
import { MarkdownPreview } from './MarkdownPreview.tsx'
import { PluginUpdateDialog, usePluginUpdate } from './PluginUpdateDialog.tsx'
import {
  compileNameFilter,
  countByClass,
  filterRows,
  groupRows,
  splitSkillGroups,
  type SkillTab,
} from './skillGroups.ts'
import { SkillList } from './SkillList.tsx'
import { SkillUpdatePanel } from './SkillUpdatePanel.tsx'
import { ToolGroups } from './ToolGroups.tsx'

export function CapabilityCatalog(props: {
  remote: CapabilityPolicyRemote
  snapshot: CapabilitySnapshot
  diagnostics: import('./catalog-client.ts').CapabilityDiagnostics | null
  openServers: ReadonlySet<string>
  busy: boolean
  activeTab: 'tools' | 'skills'
  t: CapabilitySectionInjected['t']
  onTabChange: (tab: 'tools' | 'skills') => void
  onToggleServer: (server: string) => void
  onCycle: (ids: readonly string[], kind: 'tool' | 'skill') => void
  /** Rebuild the host catalog and re-read it now. */
  onRefresh: () => void
  /** Wait for tools from a newly registered MCP server to appear. */
  onRefreshMcp: (serverName: string) => void
  /** Surface a one-line message in the section header. */
  onNotice: (message: string | null) => void
}): ReactElement {
  const {
    remote,
    snapshot,
    diagnostics,
    openServers,
    busy,
    activeTab,
    t,
    onTabChange,
    onToggleServer,
    onCycle,
    onRefresh,
    onRefreshMcp,
    onNotice,
  } = props
  const currentPreset = useContext(CapabilityModeContext)?.preset ?? ''
  const modeName = useContext(CapabilityModeContext)!.modeName
  const pluginUpdate = usePluginUpdate(remote)
  const { updateStatus, updatePhase, setUpdateDialogOpen } = pluginUpdate
  /** Name filter, shared by both tabs: it narrows whichever list is shown. */
  const [filter, setFilter] = useState('')
  // Distinguishes "nothing to show" from "the filter matched nothing".
  const nameFilter = compileNameFilter(filter)
  const needle = nameFilter.needle
  // The two labels only the client can supply: both are localized or rendered,
  // and both are what an operator actually reads off the screen.
  const shownRows = filterRows(snapshot.rows, nameFilter, {
    builtIn: t('builtInGroup'),
    source: source => sourceLabel(source, t),
    preset: modeName,
  })
  const { servers, skills } = groupRows(shownRows)
  // Grouping rules live in `skillGroups.ts` so they are testable; see that
  // module for why the preset split keys off `preset` and not `source`.
  const { presetSkills, presetGroups, projectSkills, globalSkills } = splitSkillGroups(skills)
  // Which sub-tab the Skills panel shows. Persists across top-tab switches.
  const [skillTab, setSkillTab] = useState<SkillTab>('global')
  // Per-tab statistics: the Tools tab counts tool rows; the Skills tab counts
  // the currently active global/project/preset sub-tab.
  const statRows =
    activeTab === 'tools'
      ? shownRows.filter(r => r.kind === 'tool')
      : skillTab === 'project'
        ? projectSkills
        : skillTab === 'preset'
          ? presetSkills
          : globalSkills
  const summary = CAPABILITY_TIERS.map(cls => ({ cls, count: countByClass(statRows, cls) }))

  /** Tool-detail modal: one schema popup at a time. */
  const [toolDetail, setToolDetail] = useState<{
    id: string
    status: 'loading' | 'ready' | 'error'
    detail?: ToolDetail
    message?: string
  } | null>(null)

  /** Fetch and show the model-facing tool definition (name/description/parameters). */
  const openToolDetail = useCallback(
    async (id: string) => {
      setToolDetail({ id, status: 'loading' })
      try {
        const detail = unwrap(await remote.getDetail(id), 'capabilityPolicy.getDetail')
        setToolDetail(
          detail === undefined
            ? { id, status: 'error', message: t('detailNotFound') }
            : { id, status: 'ready', detail },
        )
      } catch (error) {
        setToolDetail({ id, status: 'error', message: String(error) })
      }
    },
    [remote, t],
  )
  const catalog = useCatalogDocs(remote, t, onNotice)
  const { openCatalogDocs } = catalog

  const [searchEdit, setSearchEdit] = useState<{
    status: 'loading' | 'ready' | 'error'
    id: string
    kind: 'tool' | 'skill'
    metadata?: SearchMetadata
    message?: string
  } | null>(null)
  const [searchDescription, setSearchDescription] = useState('')
  const [searchSaving, setSearchSaving] = useState(false)
  const openSearchEdit = useCallback(
    async (id: string, kind: 'tool' | 'skill') => {
      setSearchEdit({ status: 'loading', id, kind })
      try {
        const metadata = unwrap(await remote.getSearchMetadata(id, kind), 'capabilityPolicy.getSearchMetadata')
        if (metadata === undefined) throw new Error(t('detailNotFound'))
        setSearchDescription(metadata.description ?? metadata.defaultDescription)
        setSearchEdit({ status: 'ready', id, kind, metadata })
      } catch (error) {
        setSearchEdit({ status: 'error', id, kind, message: String(error) })
      }
    },
    [remote, t],
  )
  const saveSearchEdit = useCallback(async () => {
    if (searchEdit === null || searchEdit.status !== 'ready') return
    setSearchSaving(true)
    try {
      unwrap(
        await remote.updateSearchMetadata({
          id: searchEdit.id,
          kind: searchEdit.kind,
          description: searchDescription,
        }),
        'capabilityPolicy.updateSearchMetadata',
      )
      setSearchEdit(null)
      onNotice(t('searchMetadataSaved'))
    } catch (error) {
      setSearchEdit({ ...searchEdit, message: String(error) })
    } finally {
      setSearchSaving(false)
    }
  }, [searchEdit, searchDescription, remote, onNotice, t])
  /** 注册能力 modal; its default sub-tab follows `activeTab`. */
  const [registerOpen, setRegisterOpen] = useState(false)
  /** 编辑 target; at most one is set. */
  const [editMcp, setEditMcp] = useState<McpLocation | undefined>(undefined)
  const [editSkill, setEditSkill] = useState<SkillLocation | undefined>(undefined)
  const [skillUpdatesAvailable, setSkillUpdatesAvailable] = useState(0)
  /**
   * Skill directories registered under the skill root. Only those can be
   * edited: a project or bundled skill has no row to repoint, so its row gets
   * no 编辑 button rather than a button that always fails.
   */
  const [editableSkills, setEditableSkills] = useState<ReadonlySet<string>>(new Set())

  // Reloaded when a skill's identity or root changes, so a skill registered or
  // removed elsewhere — and one just adopted — updates its own button. The
  // source is part of the key because 纳入管理 is exactly that: it flips
  // `user-agents`/`custom` to `user-dsh` without touching the id, and a
  // source flip is when a row must trade its 来源 label back for an 编辑 button.
  // Keyed on these two fields rather than the whole snapshot: every tier click
  // replaces the snapshot twice (optimistic, then reconcile) without touching
  // either, and depending on it would re-list the skill roots each time for no
  // reason.
  const skillSignature = skills.map(skill => `${skill.id}\u0000${skill.source ?? ''}`).join('\u0001')
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const rows = unwrap(await remote.listSkillLocations(), 'capabilityPolicy.listSkillLocations')
        // Matched on the name the skill declares, not the entry's own name: a
        // row is keyed by the former, and an entry whose symlink is named after
        // its source directory rather than the skill would otherwise never
        // match — leaving it without an 编辑 button though it is editable.
        if (!cancelled) setEditableSkills(new Set(rows.map(row => row.skillName ?? row.name)))
      } catch {
        // Leave the set empty.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [remote, skillSignature])

  /** Open the 编辑 form for the MCP server behind a Tools-tab group header. */
  const openMcpEdit = useCallback(
    async (serverName: string) => {
      try {
        const rows = unwrap(await remote.listLocations(), 'capabilityPolicy.listLocations')
        const found = rows.find(row => row.serverName === serverName)
        if (found === undefined) {
          onNotice(t('notEditable'))
          return
        }
        setEditMcp(found)
      } catch (e) {
        onNotice(String(e))
      }
    },
    [remote, t, onNotice],
  )

  /**
   * Adopt a skill that dsh discovered from a user-level root this plugin reads
   * but does not manage: link its own directory into the user root so it becomes
   * an editable entry. The content is untouched.
   */
  const adoptSkill = useCallback(
    async (name: string) => {
      try {
        const entry = unwrap(await remote.adoptSkillLocation(name), 'capabilityPolicy.adoptSkillLocation')
        onNotice(t('skillAdopted', { path: entry }))
        onRefresh()
      } catch (e) {
        onNotice(String(e))
      }
    },
    [remote, t, onNotice, onRefresh],
  )

  /**
   * Open the 编辑 form for a managed skill entry. `name` is the skill's declared
   * name, which is what the row and the panel address it by — an entry is
   * matched on that rather than on its own, possibly different, name. A bare
   * name can exist in both the user root and a project root, so the row's source
   * decides which entry the click meant; without it we fall back to the first
   * match.
   */
  const openSkillEdit = useCallback(
    async (name: string, source?: string) => {
      try {
        const rows = unwrap(await remote.listSkillLocations(), 'capabilityPolicy.listSkillLocations')
        const wanted: 'project' | 'user' = PROJECT_SKILL_SOURCES.has(source ?? '') ? 'project' : 'user'
        const named = rows.filter(row => (row.skillName ?? row.name) === name)
        const found = named.find(row => row.root === wanted) ?? named[0]
        if (found === undefined) {
          onNotice(t('notEditable'))
          return
        }
        setEditSkill(found)
      } catch (e) {
        onNotice(String(e))
      }
    },
    [remote, t, onNotice],
  )

  const skillDiagnosticCount =
    diagnostics === null
      ? 0
      : diagnostics.unavailableSkills.length +
        diagnostics.shadowedSkills.length +
        diagnostics.brokenPresets.length +
        diagnostics.unbrowseableSkills.length +
        diagnostics.undocumentedSkills.length

  return (
    <>
      <div className="mc-heading-row">
        <div className="mc-heading-meta">
          <h2 className="mc-heading">{t('title')}</h2>
          <span className="mc-version" title={PLUGIN_TITLE}>
            v{PLUGIN_VERSION}
          </span>
          <span className="mc-source" title={currentPreset}>
            {t('currentPreset', { preset: modeName(currentPreset) })}
          </span>
          {updateStatus?.updateAvailable &&
            (updateStatus.updatable || updateStatus.reason === 'local') &&
            updatePhase !== 'done' && (
              <ClientUiPrimitives.Button
                type="button"
                variant="primary"
                size="sm"
                className="mc-update-check"
                title={t('updateAvailable', { version: updateStatus.latest })}
                disabled={updatePhase === 'installing'}
                onClick={() => setUpdateDialogOpen(true)}
              >
                {t('newVersion')}
              </ClientUiPrimitives.Button>
            )}
        </div>
        <div className="mc-heading-actions">
          <button type="button" className="mc-catalog-btn" onClick={() => setRegisterOpen(true)}>
            {t('registerCapability')}
          </button>
          <button type="button" className="mc-catalog-btn" onClick={() => void openCatalogDocs()}>
            {t('viewCatalog')}
          </button>
          <a
            className="mc-feedback-link"
            href="https://github.com/PKUfudawei/dsh-capability-menu"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('feedback')}
          >
            {t('feedback')}
          </a>
        </div>
      </div>
      {(updatePhase === 'done' ||
        (updateStatus?.updateAvailable && !updateStatus.updatable && updateStatus.reason !== 'local')) && (
        <div className="mc-update-status" role="status">
          <span>
            {updatePhase === 'done'
              ? t(updateStatus?.reason === 'local' ? 'pluginSwitched' : 'pluginUpdated')
              : t('updateAvailable', { version: updateStatus?.latest ?? '' })}
          </span>
          {updatePhase !== 'done' && updateStatus?.updateAvailable && !updateStatus.updatable && (
            <span>
              {t(updateStatus.reason === 'non-registry' ? 'pluginNonRegistrySource' : 'pluginProfileUnavailable')}
            </span>
          )}
        </div>
      )}
      <p className="mc-desc">{t('desc')}</p>
      {diagnostics !== null && skillDiagnosticCount > 0 && (
        <details className="mc-diagnostics">
          <summary>{t('diagnosticTitle', { count: skillDiagnosticCount })}</summary>
          {diagnostics.unavailableSkills.map((item, index) => (
            <div key={`unavailable-${item.name}-${item.preset ?? ''}-${index}`}>
              {t('diagnosticUnavailable', {
                name: item.name,
                source: item.source,
                preset: item.preset ? ` / ${modeName(item.preset)}` : '',
              })}
            </div>
          ))}
          {diagnostics.shadowedSkills.map((item, index) => (
            <div key={`shadowed-${item.name}-${item.shadowedFrom}-${index}`}>
              {t('diagnosticShadowed', { name: item.name, winner: item.selectedFrom, hidden: item.shadowedFrom })}
            </div>
          ))}
          {diagnostics.brokenPresets.map(item => (
            <div key={`broken-${item.id}`}>{t('diagnosticBroken', { id: modeName(item.id), reason: item.reason })}</div>
          ))}
          {diagnostics.unbrowseableSkills.map(item => (
            <div key={`browse-${item.name}`}>
              {t('diagnosticUnbrowseable', { name: item.name, reason: item.reason })}
            </div>
          ))}
          {diagnostics.undocumentedSkills.map(item => (
            <div key={`undocumented-${item.name}`}>
              {t('diagnosticUndocumented', { name: item.name, summary: item.summary })}
            </div>
          ))}
        </details>
      )}

      <div className="mc-tabs">
        <div className="mc-tab-group" role="tablist" aria-label={t('title')}>
          <button
            type="button"
            role="tab"
            className="mc-tab"
            aria-selected={activeTab === 'tools'}
            data-active={activeTab === 'tools' ? 'true' : undefined}
            onClick={() => onTabChange('tools')}
          >
            {t('toolsGroup')}
          </button>
          <button
            type="button"
            role="tab"
            className="mc-tab"
            aria-selected={activeTab === 'skills'}
            data-active={activeTab === 'skills' ? 'true' : undefined}
            onClick={() => onTabChange('skills')}
          >
            {t('skillsGroup')}
            {skillUpdatesAvailable > 0 ? ` · ${skillUpdatesAvailable}` : ''}
          </button>
        </div>
        <div className="mc-summary">
          {summary.map(({ cls, count }) => (
            <span key={cls} className={`mc-chip mc-chip--${cls}`}>
              <span className={`mc-dot mc-dot--${cls}`} aria-hidden="true" />
              {t(TIER_LABEL_KEYS[cls])} · {count}
            </span>
          ))}
        </div>
      </div>

      {/* Name filter. A long list is the actual problem behind "why can't I find
          this capability" — grouping only helps when you already know where to
          look — and one box serves both tabs. It matches the row name *and* the
          group the row sits in (server / source root / preset), because typing
          系统 should find 系统内置 and typing cordis should find that preset's
          skills. Hidden when there is nothing to filter at all, so the empty
          catalog keeps its plain message. */}
      {snapshot.rows.length > 0 && (
        <div className="mc-filter">
          <input
            type="search"
            value={filter}
            placeholder={t('filterByName')}
            aria-label={t('filterByName')}
            title={t('filterHint')}
            onChange={e => setFilter(e.target.value)}
          />
        </div>
      )}

      <ToolGroups
        servers={servers}
        openServers={openServers}
        busy={busy}
        activeTab={activeTab}
        needle={needle}
        t={t}
        onCycle={onCycle}
        onToggleServer={onToggleServer}
        openMcpEdit={openMcpEdit}
        openToolDetail={openToolDetail}
        openSearchEdit={openSearchEdit}
      />

      <div
        role="tabpanel"
        hidden={activeTab !== 'skills'}
        className={`mc-panel${skills.length > 0 ? ' mc-panel--tight' : ''}`}
      >
        <div className="mc-panel-inner">
          {!snapshot.rows.some(row => row.kind === 'skill') ? (
            <p className="mc-empty">{needle === '' ? t('emptySkills') : t('filterNoMatch')}</p>
          ) : (
            <>
              <SkillUpdatePanel
                remote={remote}
                filteredSkills={needle === '' ? undefined : skills}
                t={t}
                onUpdated={onRefresh}
                onAvailableCount={setSkillUpdatesAvailable}
                tabs={
                  <div className="mc-tab-group" role="tablist" aria-label={t('skillsGroup')}>
                    <button
                      type="button"
                      role="tab"
                      className="mc-tab"
                      aria-selected={skillTab === 'global'}
                      data-active={skillTab === 'global' ? 'true' : undefined}
                      onClick={() => setSkillTab('global')}
                    >
                      {t('globalSkills')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="mc-tab"
                      aria-selected={skillTab === 'project'}
                      data-active={skillTab === 'project' ? 'true' : undefined}
                      onClick={() => setSkillTab('project')}
                    >
                      {t('projectSkills')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="mc-tab"
                      aria-selected={skillTab === 'preset'}
                      data-active={skillTab === 'preset' ? 'true' : undefined}
                      onClick={() => setSkillTab('preset')}
                    >
                      {t('presetSkills')}
                    </button>
                  </div>
                }
              />
              {skillTab === 'global' ? (
                globalSkills.length > 0 ? (
                  <SkillList
                    skills={globalSkills}
                    remote={remote}
                    busy={busy}
                    t={t}
                    onCycle={onCycle}
                    editableSkills={editableSkills}
                    onEditSkill={openSkillEdit}
                    onAdoptSkill={adoptSkill}
                    onEditSearch={id => void openSearchEdit(id, 'skill')}
                  />
                ) : (
                  <p className="mc-empty">{t(needle === '' ? 'emptyGlobalSkills' : 'filterNoMatch')}</p>
                )
              ) : skillTab === 'project' ? (
                projectSkills.length > 0 ? (
                  <SkillList
                    skills={projectSkills}
                    remote={remote}
                    busy={busy}
                    t={t}
                    onCycle={onCycle}
                    editableSkills={editableSkills}
                    onEditSkill={openSkillEdit}
                    onAdoptSkill={adoptSkill}
                    onEditSearch={id => void openSearchEdit(id, 'skill')}
                  />
                ) : (
                  <p className="mc-empty">{t(needle === '' ? 'emptyProjectSkills' : 'filterNoMatch')}</p>
                )
              ) : /* One section per preset (preset id as a heading) rather than a
                   fourth level of tabs: the id is provenance, not navigation. */
              presetGroups.length > 0 ? (
                presetGroups.map(([preset, group]) => (
                  <div key={preset} className="mc-skill-group">
                    <div className="mc-skill-group-title" title={preset}>
                      {modeName(preset)}
                    </div>
                    <SkillList
                      skills={group}
                      remote={remote}
                      busy={busy}
                      t={t}
                      onCycle={onCycle}
                      editableSkills={editableSkills}
                      onEditSkill={openSkillEdit}
                      onAdoptSkill={adoptSkill}
                      onEditSearch={id => void openSearchEdit(id, 'skill')}
                    />
                  </div>
                ))
              ) : (
                <p className="mc-empty">{t(needle === '' ? 'emptyPresetSkills' : 'filterNoMatch')}</p>
              )}
            </>
          )}
        </div>
      </div>

      {toolDetail !== null && (
        <div className="mc-preview-mask" onClick={() => setToolDetail(null)}>
          <div className="mc-preview" onClick={e => e.stopPropagation()}>
            <div className="mc-preview-head">
              <span className="mc-preview-title">{toolDetail.detail?.name ?? toolDetail.id}</span>
              <button type="button" className="mc-preview-close" onClick={() => setToolDetail(null)}>
                {t('previewClose')}
              </button>
            </div>
            {toolDetail.status === 'loading' && <div className="mc-preview-hint">…</div>}
            {toolDetail.status === 'error' && <div className="mc-preview-hint">{toolDetail.message}</div>}
            {toolDetail.status === 'ready' && toolDetail.detail !== undefined && (
              <div className="mc-preview-body">
                {toolDetail.detail.description.length > 0 && (
                  <div className="mc-tool-description">
                    <MarkdownPreview text={toolDetail.detail.description} t={t} />
                  </div>
                )}
                <pre className="mc-preview-plain">
                  {JSON.stringify(
                    {
                      type: 'function',
                      function: {
                        name: toolDetail.detail.name,
                        parameters: toolDetail.detail.parameters,
                      },
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      <PluginUpdateDialog update={pluginUpdate} t={t} />

      {searchEdit !== null && (
        <div className="mc-preview-mask" onClick={() => setSearchEdit(null)}>
          <div className="mc-preview mc-search-dialog" onClick={e => e.stopPropagation()}>
            <div className="mc-preview-head">
              <span className="mc-preview-title">
                {t('editSearchMetadata')} · {searchEdit.id}
              </span>
              <button type="button" className="mc-preview-close" onClick={() => setSearchEdit(null)}>
                {t('previewClose')}
              </button>
            </div>
            {searchEdit.status === 'loading' && <div className="mc-preview-hint">…</div>}
            {searchEdit.status === 'error' && <div className="mc-preview-hint">{searchEdit.message}</div>}
            {searchEdit.status === 'ready' && (
              <div className="mc-confirm-body">
                <div className="mc-search-field">
                  <div className="mc-search-label-row">
                    <label htmlFor="mc-search-description">{t('searchDescription')}</label>
                    <span id="mc-search-description-note">{t('searchMetadataNote')}</span>
                  </div>
                  <textarea
                    id="mc-search-description"
                    aria-describedby="mc-search-description-note"
                    value={searchDescription}
                    maxLength={searchEdit.metadata?.maxChars}
                    disabled={searchSaving}
                    onChange={e => setSearchDescription(e.target.value)}
                  />
                </div>
                <span className="mc-search-hint">
                  {searchDescription.length}/{searchEdit.metadata?.maxChars}
                </span>
                {searchEdit.message !== undefined && <p className="mc-error">{searchEdit.message}</p>}
                <div className="mc-confirm-actions">
                  {searchDescription !== searchEdit.metadata?.defaultDescription && (
                    <button
                      type="button"
                      className="mc-preview-close mc-search-restore"
                      disabled={searchSaving}
                      title={t('searchMetadataRestoreHint')}
                      onClick={() => setSearchDescription(searchEdit.metadata?.defaultDescription ?? '')}
                    >
                      {t('searchMetadataRestore')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="mc-preview-close"
                    disabled={searchSaving}
                    onClick={() => void saveSearchEdit()}
                  >
                    {t('searchMetadataSave')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {(registerOpen || editMcp !== undefined || editSkill !== undefined) && (
        <LocationModal
          remote={remote}
          t={t}
          defaultKind={activeTab === 'skills' ? 'skill' : 'mcp'}
          {...(editMcp !== undefined ? { editMcp } : {})}
          {...(editSkill !== undefined ? { editSkill } : {})}
          onClose={() => {
            setRegisterOpen(false)
            setEditMcp(undefined)
            setEditSkill(undefined)
          }}
          onChanged={(notice, refreshMcpServer) => {
            if (refreshMcpServer !== undefined) onRefreshMcp(refreshMcpServer)
            else onRefresh()
            // A registration that lands in a project root is worth reporting:
            // whether it is visible depends on which project the session runs in.
            if (notice !== undefined) onNotice(notice)
          }}
        />
      )}

      <CatalogDocsDialog catalog={catalog} t={t} />
    </>
  )
}
