import { useCallback, useState } from 'react'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import type { CapabilityPolicyRemote, CatalogDocs } from './catalog-client.ts'
import { unwrap } from './catalog-client.ts'
import { PolicyTransfer } from './PolicyTransfer.tsx'
import { SearchSettingsTransfer } from './SearchSettingsTransfer.tsx'
import type { CapabilityRow } from './catalog-client.ts'
import type { PresetPolicySaves } from './preset-policy-saves.ts'

export function useCatalogDocs(
  remote: CapabilityPolicyRemote,
  t: CapabilitySectionInjected['t'],
  onNotice: (message: string | null) => void,
) {
  /** Current exposure rules and summaries from the live search index. */
  const [catalogDocs, setCatalogDocs] = useState<
    { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; docs: CatalogDocs } | null
  >(null)

  const [catalogTab, setCatalogTab] = useState<'policy' | 'catalog'>('policy')

  const [summaryLimitDraft, setSummaryLimitDraft] = useState('')

  const [summaryLimitSaving, setSummaryLimitSaving] = useState(false)

  const [summaryLimitError, setSummaryLimitError] = useState<string | undefined>(undefined)

  /** Fetch exposure rules, searchable summaries, and the description limit. */
  const openCatalogDocs = useCallback(async () => {
    setCatalogDocs({ status: 'loading' })
    try {
      const docs = unwrap(await remote.getCatalogDocs(), 'capabilityPolicy.getCatalogDocs')
      setSummaryLimitDraft(String(docs.summaryMaxChars))
      setSummaryLimitError(undefined)
      setCatalogDocs({ status: 'ready', docs })
    } catch (error) {
      setCatalogDocs({ status: 'error', message: String(error) })
    }
  }, [remote])

  const saveSummaryLimit = useCallback(async () => {
    if (catalogDocs?.status !== 'ready') return
    const value = Number(summaryLimitDraft)
    if (!/^\d+$/.test(summaryLimitDraft) || !Number.isSafeInteger(value) || value < 20) {
      setSummaryLimitError(t('summaryLimitInvalid'))
      return
    }
    setSummaryLimitSaving(true)
    setSummaryLimitError(undefined)
    try {
      unwrap(await remote.updateSummaryMaxChars(value), 'capabilityPolicy.updateSummaryMaxChars')
      const docs = unwrap(await remote.getCatalogDocs(), 'capabilityPolicy.getCatalogDocs')
      setCatalogDocs({ status: 'ready', docs })
      setSummaryLimitDraft(String(docs.summaryMaxChars))
      onNotice(t('summaryLimitSaved'))
    } catch (error) {
      setSummaryLimitError(String(error))
    } finally {
      setSummaryLimitSaving(false)
    }
  }, [catalogDocs, summaryLimitDraft, remote, onNotice, t])
  return {
    catalogDocs,
    setCatalogDocs,
    catalogTab,
    setCatalogTab,
    summaryLimitDraft,
    setSummaryLimitDraft,
    summaryLimitSaving,
    summaryLimitError,
    setSummaryLimitError,
    openCatalogDocs,
    saveSummaryLimit,
  }
}

export function CatalogDocsDialog({
  catalog,
  t,
  remote,
  preset,
  modeLabel,
  rows,
  saves,
}: {
  catalog: ReturnType<typeof useCatalogDocs>
  t: CapabilitySectionInjected['t']
  remote: CapabilityPolicyRemote
  preset: string
  modeLabel: string
  rows: readonly CapabilityRow[]
  saves: PresetPolicySaves
}) {
  const {
    catalogDocs,
    setCatalogDocs,
    catalogTab,
    setCatalogTab,
    summaryLimitDraft,
    setSummaryLimitDraft,
    summaryLimitSaving,
    summaryLimitError,
    setSummaryLimitError,
    saveSummaryLimit,
  } = catalog
  return (
    <>
      {catalogDocs !== null && (
        <div className="mc-preview-mask" onClick={() => setCatalogDocs(null)}>
          <div className="mc-preview" onClick={e => e.stopPropagation()}>
            <div className="mc-preview-head">
              <span className="mc-preview-title">{t('viewCatalog')}</span>
              <button type="button" className="mc-preview-close" onClick={() => setCatalogDocs(null)}>
                {t('previewClose')}
              </button>
            </div>
            {catalogDocs.status === 'loading' && <div className="mc-preview-hint">…</div>}
            {catalogDocs.status === 'error' && <div className="mc-preview-hint">{catalogDocs.message}</div>}
            {catalogDocs.status === 'ready' && (
              <>
                <div className="mc-subtabs mc-catalog-tabs">
                  <div className="mc-tab-group" role="tablist" aria-label={t('viewCatalog')}>
                    <button
                      type="button"
                      role="tab"
                      className="mc-tab"
                      aria-selected={catalogTab === 'policy'}
                      data-active={catalogTab === 'policy' ? 'true' : undefined}
                      onClick={() => setCatalogTab('policy')}
                    >
                      {t('catalogPolicy')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="mc-tab"
                      aria-selected={catalogTab === 'catalog'}
                      data-active={catalogTab === 'catalog' ? 'true' : undefined}
                      onClick={() => setCatalogTab('catalog')}
                    >
                      {t('catalogOnDemand')}
                    </button>
                  </div>
                  <div className="mc-catalog-actions">
                    {catalogTab === 'policy' ? (
                      <PolicyTransfer key={preset} remote={remote} preset={preset} modeLabel={modeLabel} rows={rows} saves={saves} t={t} />
                    ) : catalogDocs.docs.searchSettingsEnabled ? (
                      <SearchSettingsTransfer remote={remote} t={t} onImported={() => {
                        void catalog.openCatalogDocs()
                      }} />
                    ) : null}
                  </div>
                </div>
                {catalogTab === 'policy' ? (
                  <>
                    <p className="mc-catalog-path">{t('catalogPolicyNote')}</p>
                    <pre className="mc-preview-body">{catalogDocs.docs.policyYaml}</pre>
                  </>
                ) : (
                  <>
                    <div className="mc-catalog-toolbar">
                      <p className="mc-catalog-path">
                        {t('catalogSearchNote', { count: catalogDocs.docs.onDemand.length })}
                      </p>
                      <div className="mc-summary-setting">
                        <label htmlFor="mc-summary-limit">{t('summaryLimit')}</label>
                        <input
                          id="mc-summary-limit"
                          type="number"
                          min={20}
                          step={1}
                          value={summaryLimitDraft}
                          disabled={!catalogDocs.docs.searchSettingsEnabled || summaryLimitSaving}
                          onChange={e => {
                            setSummaryLimitDraft(e.target.value)
                            setSummaryLimitError(undefined)
                          }}
                        />
                        <span>{t('summaryLimitUnit')}</span>
                        {catalogDocs.docs.searchSettingsEnabled &&
                          summaryLimitDraft !== String(catalogDocs.docs.summaryMaxChars) && (
                            <button
                              type="button"
                              className="mc-preview-close"
                              disabled={summaryLimitSaving}
                              onClick={() => void saveSummaryLimit()}
                            >
                              {t('searchMetadataSave')}
                            </button>
                          )}
                        {!catalogDocs.docs.searchSettingsEnabled && <span>{t('summaryLimitDisabled')}</span>}
                      </div>
                    </div>
                    {summaryLimitError !== undefined && (
                      <p className="mc-error mc-catalog-limit-error">{summaryLimitError}</p>
                    )}
                    <div className="mc-preview-body">
                      {catalogDocs.docs.onDemand.length === 0 && <p className="mc-preview-hint">{t('catalogEmpty')}</p>}
                      {catalogDocs.docs.onDemand.map(row => (
                        <div className="mc-search-result" key={`${row.kind}:${row.id}`}>
                          <div className="mc-search-result-head">
                            <span>{row.kind === 'tool' ? 'Tool' : 'Skill'}</span>
                            <span className="mc-search-result-id">{row.id}</span>
                          </div>
                          <p className="mc-search-result-summary">{row.summary}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
