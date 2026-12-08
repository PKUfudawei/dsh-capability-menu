import * as ClientUiPrimitives from '@deepseek-ai/dsh-client-ui-primitives'
import { useCallback, useEffect, useState } from 'react'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import type { CapabilityPolicyRemote } from './catalog-client.ts'
import { unwrap } from './catalog-client.ts'

/** Check and install plugin updates without coupling their lifecycle to catalog rendering. */
export function usePluginUpdate(remote: CapabilityPolicyRemote) {
  const [updateStatus, setUpdateStatus] = useState<import('./catalog-client.ts').SelfUpdateStatus | null>(null)
  const [updatePhase, setUpdatePhase] = useState<'idle' | 'installing' | 'done' | 'error'>('idle')
  const [updateError, setUpdateError] = useState('')
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false)
  const [sourceStepsOpen, setSourceStepsOpen] = useState(false)
  useEffect(() => {
    let cancelled = false
    const check = async (): Promise<void> => {
      try {
        const status = unwrap(await remote.checkSelfUpdate(), 'capabilityPolicy.checkSelfUpdate')
        if (!cancelled) setUpdateStatus(status)
      } catch (error) {
        if (!cancelled) console.warn('[capability-menu] update check failed:', error)
      }
    }
    const checkWhenVisible = (): void => {
      if (document.visibilityState === 'visible') void check()
    }
    void check()
    document.addEventListener('visibilitychange', checkWhenVisible)
    const interval = window.setInterval(checkWhenVisible, 15 * 60_000)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', checkWhenVisible)
      window.clearInterval(interval)
    }
  }, [remote])
  const installUpdate = useCallback(
    async (source: 'registry' | 'local') => {
      if (updateStatus === null || !updateStatus.updateAvailable) return
      if (source === 'registry' ? !updateStatus.updatable : updateStatus.reason !== 'local') return
      setUpdatePhase('installing')
      setUpdateError('')
      try {
        if (source === 'local') {
          unwrap(await remote.switchSelfToNpm(updateStatus.latest), 'capabilityPolicy.switchSelfToNpm')
        } else {
          unwrap(await remote.installSelfUpdate(updateStatus.latest), 'capabilityPolicy.installSelfUpdate')
        }
        setUpdatePhase('done')
        setUpdateDialogOpen(false)
      } catch (error) {
        setUpdateError(String(error))
        setUpdatePhase('error')
      }
    },
    [remote, updateStatus],
  )
  const closeUpdateDialog = (): void => {
    if (updatePhase === 'installing') return
    setUpdateDialogOpen(false)
    setSourceStepsOpen(false)
    if (updatePhase === 'error') setUpdatePhase('idle')
  }
  return {
    updateStatus,
    updatePhase,
    updateError,
    updateDialogOpen,
    setUpdateDialogOpen,
    sourceStepsOpen,
    setSourceStepsOpen,
    installUpdate,
    closeUpdateDialog,
  }
}

export function PluginUpdateDialog({
  update,
  t,
}: {
  update: ReturnType<typeof usePluginUpdate>
  t: CapabilitySectionInjected['t']
}) {
  const {
    updateStatus,
    updatePhase,
    updateError,
    updateDialogOpen,
    sourceStepsOpen,
    setSourceStepsOpen,
    installUpdate,
    closeUpdateDialog,
  } = update
  return (
    <>
      {updateDialogOpen && updateStatus?.updateAvailable && (
        <div className="mc-preview-mask" onClick={closeUpdateDialog}>
          <div
            className="mc-preview mc-update-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mc-update-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="mc-preview-head">
              <span id="mc-update-title" className="mc-preview-title">
                {t('updateDialogTitle')}
              </span>
              <button
                type="button"
                className="mc-preview-close"
                disabled={updatePhase === 'installing'}
                onClick={closeUpdateDialog}
              >
                {t('previewClose')}
              </button>
            </div>
            <div className="mc-confirm-body">
              <p>{t('updateVersionComparison', { current: updateStatus.current, latest: updateStatus.latest })}</p>
              <p>{t(updateStatus.reason === 'local' ? 'updateLocalNote' : 'updateNpmNote')}</p>
              {updateStatus.reason === 'local' && sourceStepsOpen && (
                <div className="mc-update-steps">
                  <p>{t('updateSourceStepsIntro')}</p>
                  {updateStatus.sourcePath && <p className="mc-confirm-path">{updateStatus.sourcePath}</p>}
                  <pre>{'git pull\npnpm install\npnpm run build'}</pre>
                  <p>{t('updateSourceStepsRestart')}</p>
                </div>
              )}
              {updatePhase === 'installing' && <p role="status">{t('updatingPlugin')}</p>}
              {updatePhase === 'error' && (
                <p className="mc-error" role="alert">
                  {t('pluginUpdateFailed')} {updateError}
                </p>
              )}
              <div className="mc-confirm-actions mc-update-actions">
                <ClientUiPrimitives.Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mc-update-cancel"
                  disabled={updatePhase === 'installing'}
                  onClick={closeUpdateDialog}
                >
                  {t('cancel')}
                </ClientUiPrimitives.Button>
                {updateStatus.reason === 'local' && (
                  <ClientUiPrimitives.Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={updatePhase === 'installing'}
                    onClick={() => setSourceStepsOpen(value => !value)}
                  >
                    {t(sourceStepsOpen ? 'updateSourceStepsHide' : 'updateSourceSteps')}
                  </ClientUiPrimitives.Button>
                )}
                <ClientUiPrimitives.Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={updatePhase === 'installing'}
                  onClick={() => void installUpdate(updateStatus.reason === 'local' ? 'local' : 'registry')}
                >
                  {t(updateStatus.reason === 'local' ? 'switchAndInstall' : 'installUpdate')}
                </ClientUiPrimitives.Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
