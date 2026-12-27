import type { KeyboardEvent } from 'react'
import { BUILT_IN_SERVER } from '../constants.ts'
import {
  CAPABILITY_TIERS,
  IconTriangleRightFill,
  NEXT_TIER,
  PolicyChoiceControl,
  TIER_LABEL_KEYS,
  type CapabilityTier,
} from './capability-controls.tsx'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import { countByClass, groupRows } from './skillGroups.ts'

/** Server groups and tool rows; dialog state is owned by the catalog. */
export function ToolGroups({
  servers,
  openServers,
  busy,
  activeTab,
  needle,
  t,
  onCycle,
  onToggleServer,
  openMcpEdit,
  openToolDetail,
  openSearchEdit,
}: {
  servers: ReturnType<typeof groupRows>['servers']
  openServers: ReadonlySet<string>
  busy: boolean
  activeTab: 'tools' | 'skills'
  needle: string
  t: CapabilitySectionInjected['t']
  onCycle(ids: readonly string[], kind: 'tool'): void
  onToggleServer(server: string): void
  openMcpEdit(server: string): Promise<void>
  openToolDetail(id: string): Promise<void>
  openSearchEdit(id: string, kind: 'tool'): Promise<void>
}) {
  return (
    <div role="tabpanel" hidden={activeTab !== 'tools'} className="mc-panel">
      <div className="mc-panel-inner">
        {servers.length === 0 ? (
          <p className="mc-empty">{needle === '' ? t('emptyTools') : t('filterNoMatch')}</p>
        ) : (
          <>
            {servers.map(({ server, tools }) => {
              const open = openServers.has(server)
              const counts = CAPABILITY_TIERS.map(cls => ({ cls, count: countByClass(tools, cls) }))
              return (
                <div key={server} className="mc-group">
                  <div
                    className="mc-group-header"
                    role="button"
                    tabIndex={0}
                    aria-expanded={open}
                    onClick={() => onToggleServer(server)}
                    onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onToggleServer(server)
                      }
                    }}
                  >
                    <IconTriangleRightFill size={12} className={`mc-chevron${open ? ' mc-chevron--open' : ''}`} />
                    <span className="mc-server-name">{server === BUILT_IN_SERVER ? t('builtInGroup') : server}</span>
                    <span className="mc-server-count">{t('toolCount', { count: tools.length })}</span>
                    <span className="mc-server-meta">
                      <span className="mc-counts">
                        {counts
                          .filter(({ count }) => count > 0)
                          .map(({ cls, count }) => (
                            <button
                              key={cls}
                              type="button"
                              className={`mc-count mc-count--${cls}`}
                              disabled={busy || !tools.some(tool => tool.class === cls && !tool.mandatory)}
                              title={t('groupCycleHint', {
                                from: t(TIER_LABEL_KEYS[cls]),
                                to: t(TIER_LABEL_KEYS[NEXT_TIER[cls]]),
                              })}
                              aria-label={t('groupCycleHint', {
                                from: t(TIER_LABEL_KEYS[cls]),
                                to: t(TIER_LABEL_KEYS[NEXT_TIER[cls]]),
                              })}
                              onKeyDown={event => event.stopPropagation()}
                              onClick={event => {
                                event.stopPropagation()
                                onCycle(
                                  tools.filter(tool => tool.class === cls && !tool.mandatory).map(tool => tool.id),
                                  'tool',
                                )
                              }}
                            >
                              <span className={`mc-dot mc-dot--${cls}`} aria-hidden="true" />
                              {t(TIER_LABEL_KEYS[cls])} {count}
                            </button>
                          ))}
                      </span>
                      {/* The built-in group is not a real MCP server: there is
                            no row to edit, so it gets no button. */}
                      {server !== BUILT_IN_SERVER && (
                        <button
                          type="button"
                          className="mc-count mc-count--action"
                          disabled={busy}
                          onClick={(e: { stopPropagation(): void }) => {
                            e.stopPropagation()
                            void openMcpEdit(server)
                          }}
                        >
                          {t('edit')}
                        </button>
                      )}
                    </span>
                  </div>
                  {open && (
                    <div className="mc-tools">
                      {tools.map(tool => (
                        <div
                          key={tool.id}
                          className="mc-tool"
                          title={`${tool.classLabel ?? tool.class} · ${tool.policySource ?? 'global'}`}
                          role="button"
                          tabIndex={0}
                          aria-label={tool.name}
                          onClick={() => void openToolDetail(tool.id)}
                          onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              void openToolDetail(tool.id)
                            }
                          }}
                        >
                          <span className="mc-tool-name" title={tool.name}>
                            {server !== BUILT_IN_SERVER && tool.name.startsWith(`mcp__${server}__`)
                              ? tool.name.slice(`mcp__${server}__`.length)
                              : tool.name}
                          </span>
                          <span className="mc-tool-meta">
                            {tool.mandatory && <span className="mc-tag">{t('mandatory')}</span>}
                            {tool.class === 'on-demand' && (
                              <button
                                type="button"
                                className="mc-count mc-count--action"
                                title={t('editSearchMetadata')}
                                onClick={(e: { stopPropagation(): void }) => {
                                  e.stopPropagation()
                                  void openSearchEdit(tool.id, 'tool')
                                }}
                              >
                                {t('searchMetadataButton')}
                              </button>
                            )}
                            <PolicyChoiceControl
                              id={tool.id} kind="tools" source={tool.policySource}
                              tier={tool.class as CapabilityTier}
                              disabled={busy || tool.mandatory}
                              onCycle={() => onCycle([tool.id], 'tool')}
                            />
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </>
        )}
      </div>
    </div>
  )
}
