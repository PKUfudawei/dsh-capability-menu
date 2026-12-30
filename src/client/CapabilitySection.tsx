import type { ReactElement } from 'react'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { CapabilityModeContext } from './capability-controls.tsx'
import './capability-styles.ts'
import type { CapabilitySectionProps } from './capability-ui.ts'
import { CapabilityCatalog } from './CapabilityCatalog.tsx'
import type { CapabilityPolicyRemote } from './catalog-client.ts'
import { currentPresetKey } from './current-preset.ts'
import { useCapabilityCatalog } from './useCapabilityCatalog.ts'
import { SkillSyncDialog } from './SkillSyncDialog.tsx'
export type { CapabilityKey, CapabilitySectionInjected, CapabilitySectionProps } from './capability-ui.ts'
export function CapabilitySection(props: CapabilitySectionProps): ReactElement {
  const { remoteMount, t } = props
  const state = useSyncExternalStore(remoteMount.subscribe, remoteMount.getSnapshot, remoteMount.getSnapshot)
  if (state.status === 'ready') return <SessionCapabilitySection {...props} remote={state.remote} />
  return (
    <section className="mc-section">
      {state.status === 'loading' ? (
        <p className="mc-empty">{t('desc')}…</p>
      ) : (
        <div className="mc-error">
          <p>{state.error}</p>
        </div>
      )}
    </section>
  )
}

function SessionCapabilitySection(props: CapabilitySectionProps & { remote: CapabilityPolicyRemote }): ReactElement {
  useSyncExternalStore(props.modeNames.subscribe, props.modeNames.getSnapshot, props.modeNames.getSnapshot)
  useEffect(() => {
    if (props.modeNames.status !== 'ready') void props.modeNames.load()
    return props.subscribeSignals(() => {
      void props.modeNames.load()
    })
  }, [props.modeNames, props.subscribeSignals])
  const binding = useSyncExternalStore(
    useCallback(listener => props.sessions.subscribe(listener), [props.sessions]),
    useCallback(() => currentPresetKey(props.sessions), [props.sessions]),
    () => null,
  )
  useSyncExternalStore(props.policySaves.subscribe, props.policySaves.getSnapshot, props.policySaves.getSnapshot)
  const [selected, select] = useState('')
  const ids = props.modeNames.ids
  const sessionPreset = binding ? (JSON.parse(binding) as [string, string])[1] : null
  // If a manually selected preset disappears, stop editing rather than
  // silently redirecting subsequent changes to the live conversation.
  const missing = !!selected && !ids.includes(selected)
  const preset = missing ? null : selected || sessionPreset
  const presetPicker = (
    <select className="mc-preset-picker" aria-label={props.t('editPreset')} title={props.t('editPreset')}
      value={selected} onChange={event => select(event.currentTarget.value)}>
      <option value="">
        {sessionPreset ? props.t('currentPreset', { preset: props.modeNames.name(sessionPreset) }) : props.t('followSession')}
      </option>
      {missing && <option value={selected} disabled>{selected}</option>}
      {ids.map(id => <option key={id} value={id}>{props.modeNames.name(id)}</option>)}
    </select>
  )
  return (
    <>
      {props.policySaves.failures.map(([id, queue]) => (
        <div className="mc-notice" role="alert" key={id}>
          <span>{props.t('presetSaveFailed', { preset: props.modeNames.name(id) })}</span>
          <button type="button" className="mc-catalog-btn" onClick={() => void queue.flush()}>
            {props.t('retry')}
          </button>
          <details>
            <summary>{props.t('skillErrorDetails')}</summary>
            {String(queue.error)}
          </details>
        </div>
      ))}
      {preset === null ? (
        <>
          <div className="mc-heading-row"><h2 className="mc-heading">{props.t('title')}</h2>{presetPicker}</div>
          <p className="mc-empty" role="status">{props.t(
            props.modeNames.status === 'idle' || props.modeNames.status === 'loading' ? 'loadingModes'
              : props.modeNames.status === 'error' ? 'modeListFailed'
                : ids.length > 0 ? 'loadingSessionMode' : 'waitingPreset',
          )}</p>
          {props.modeNames.status === 'error' && <button type="button" className="mc-text-btn"
            onClick={() => void props.modeNames.load()}>{props.t('retry')}</button>}
        </>
      ) : (
        <ModeCapabilitySection key={selected ? 'manual:' + selected : binding!} {...props} preset={preset} presetPicker={presetPicker} />
      )}
    </>
  )
}

function ModeCapabilitySection(
  props: Omit<CapabilitySectionProps, 'remoteMount'> & { remote: CapabilityPolicyRemote; preset: string; presetPicker: ReactElement },
): ReactElement {
  const { preset, policySaves } = props
  const revision = useSyncExternalStore(policySaves.subscribe, policySaves.getSnapshot, policySaves.getSnapshot)
  const remote = useMemo<CapabilityPolicyRemote>(() => {
    const overrides: Partial<CapabilityPolicyRemote> = {
      classifyAll: () => props.remote.classifyAll(preset),
      getCatalogDocs: () => props.remote.getCatalogDocs(preset),
      getDetail: id => props.remote.getDetail(id, preset),
    }
    return new Proxy(props.remote, {
      get(target, key) {
        return key in overrides ? overrides[key as keyof CapabilityPolicyRemote] : Reflect.get(target, key)
      },
    })
  }, [props.remote, preset])
  return (
    <CapabilityModeContext.Provider value={{ preset, modeName: props.modeNames.name, revision, t: props.t }}>
      <CapabilityCatalogPanel {...props} remote={remote} presetPicker={<>{props.presetPicker}<SkillSyncDialog remote={props.remote} source={preset} modeNames={props.modeNames} saves={policySaves} t={props.t} /></>} />
    </CapabilityModeContext.Provider>
  )
}
function CapabilityCatalogPanel(
  props: Omit<CapabilitySectionProps, 'remoteMount'> & { remote: CapabilityPolicyRemote; presetPicker: ReactElement },
): ReactElement {
  const {
    remote,
    t,
    state,
    busy,
    saveQueue,
    notice,
    retryMcp,
    refreshing,
    refreshRegisteredMcp,
    reload,
    diagnostics,
    openServers,
    activeTab,
    setActiveTab,
    toggleServer,
    cycleClass,
    refreshCatalog,
    setNotice,
  } = useCapabilityCatalog(props)

  return (
    <section className="mc-section">
      {state.status !== 'ready' && (
        <div className="mc-heading-row"><h2 className="mc-heading">{t('title')}</h2>{props.presetPicker}</div>
      )}
      {busy && !saveQueue.error && (
        <span className="mc-source" role="status">
          {t('policySavePending')}
        </span>
      )}
      {state.status === 'loading' && <p className="mc-empty">{t('desc')}…</p>}
      {state.status === 'error' && (
        <div className="mc-error">
          <p>{state.message}</p>
          {/* `gateway/internal: … failed: Failed to fetch` means the request never
              reached the server — the browser's carrier died, typically a tab
              still holding the dsh process that has since restarted. Say so,
              because "Failed to fetch" alone reads like a plugin bug. */}
          {state.message.includes('Failed to fetch') && <p className="mc-error-hint">{t('carrierFailureHint')}</p>}
          {/* The one recovery path: the automatic signals all need a snapshot to
              be on screen first, so a page that never got one has to be able to
              ask again. */}
          <div className="mc-error-actions">
            <button type="button" className="mc-catalog-btn" onClick={() => void reload()}>
              {t('retry')}
            </button>
          </div>
        </div>
      )}
      {notice !== null && (
        <div className="mc-notice">
          <span>{notice}</span>
          {retryMcp !== null && (
            <button
              type="button"
              className="mc-catalog-btn"
              disabled={refreshing}
              onClick={() => void refreshRegisteredMcp(retryMcp)}
            >
              {t('retry')}
            </button>
          )}
        </div>
      )}
      {state.status === 'ready' && (
        <CapabilityCatalog
          presetPicker={props.presetPicker}
          remote={remote}
          snapshot={state.snapshot}
          saves={props.policySaves}
          diagnostics={diagnostics}
          openServers={openServers}
          busy={refreshing}
          activeTab={activeTab}
          t={t}
          onTabChange={setActiveTab}
          onToggleServer={toggleServer}
          onCycle={cycleClass}
          onRefresh={() => void refreshCatalog()}
          onRefreshMcp={serverName => void refreshRegisteredMcp(serverName)}
          onNotice={setNotice}
        />
      )}
    </section>
  )
}
