import type { ChangeEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import {
  POLICY_SNAPSHOT_MAX_CHARS,
  PolicySnapshotError,
  createPolicySnapshot,
  parsePolicySnapshot,
  serializePolicySnapshot,
  snapshotToChoices,
  type PolicySnapshot,
  type PolicySnapshotChoice,
} from '../policy-snapshot.ts'
import { PLUGIN_VERSION } from './capability-controls.tsx'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import { unwrap, type CapabilityPolicyRemote, type CapabilityRow } from './catalog-client.ts'
import type { PresetPolicySaves } from './preset-policy-saves.ts'
import { TransferFileField } from './TransferFileField.tsx'

type TransferDialog = 'export' | 'import' | null

interface ImportPreview {
  snapshot: PolicySnapshot
  choices: PolicySnapshotChoice[]
}

/** Translate a validation or host failure into a one-line, localized message. */
function describeError(error: unknown, t: CapabilitySectionInjected['t']): string {
  if (error instanceof PolicySnapshotError) {
    switch (error.code) {
      case 'too-large': return t('policyErrorTooLarge')
      case 'invalid-json': return t('policyErrorInvalidJson')
      case 'invalid-shape': return `${t('policyErrorInvalidShape')} (${error.detail})`
      case 'unknown-field': return `${t('policyErrorUnknownField')}: ${error.detail}`
      case 'invalid-schema': return t('policyErrorInvalidSchema')
      case 'unsupported-version': return t('policyErrorUnsupportedVersion')
      case 'invalid-plugin-version': return t('policyErrorInvalidPluginVersion')
      case 'invalid-mode': return t('policyErrorInvalidMode')
      case 'mode-mismatch': return t('policyErrorModeMismatch', { mode: error.detail })
      case 'invalid-id': return `${t('policyErrorInvalidId')}: ${error.detail}`
      case 'invalid-tier': return `${t('policyErrorInvalidTier')}: ${error.detail}`
      case 'too-many-choices': return t('policyErrorTooManyChoices')
      case 'mandatory': return t('policyErrorMandatory', { names: error.detail })
    }
  }
  return error instanceof Error ? error.message : String(error)
}

/** Save a text snapshot through the browser's normal download flow. */
export function downloadJson(filename: string, text: string): void {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return
  const link = document.createElement('a')
  link.href = `data:application/json;charset=utf-8,${encodeURIComponent(text)}`
  link.download = filename
  link.rel = 'noopener'
  document.body?.appendChild(link)
  link.click()
  link.remove()
}

function exportFilename(preset: string): string {
  const safe = preset.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'mode'
  return `capability-menu-policy-${safe}.json`
}

/**
 * Export / import the current mode's explicit policy choices.
 *
 * Export reads the stored choices through `capabilityPolicy/getPolicyChoices`
 * and shows a versioned JSON snapshot. Import strictly validates a pasted or
 * chosen file, asks for confirmation, and applies the snapshot through the
 * same `PresetPolicySaves` / `setPolicyChoices` queue the tier buttons use.
 * Nothing is written anywhere else, and no other RPC is called.
 */
export function PolicyTransfer({ remote, preset, modeLabel, rows, saves, t }: {
  remote: CapabilityPolicyRemote
  preset: string
  modeLabel: string
  rows: readonly CapabilityRow[]
  saves: PresetPolicySaves
  t: CapabilitySectionInjected['t']
}) {
  const [open, setOpen] = useState<TransferDialog>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [exported, setExported] = useState<PolicySnapshot | null>(null)
  const [importText, setImportText] = useState('')
  const [fileName, setFileName] = useState('')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (open !== null) dialogRef.current?.showModal()
  }, [open])

  const mandatoryTools = (): string[] => rows.filter(row => row.mandatory).map(row => row.id)

  const openExport = async () => {
    setOpen('export')
    setExported(null)
    setError('')
    setStatus('')
    if (typeof remote.getPolicyChoices !== 'function') {
      setError(t('policyUnavailable'))
      return
    }
    setBusy(true)
    try {
      // Include edits still waiting for the debounce or an in-flight write.
      // A failed save must not produce an apparently complete, stale backup.
      const queue = saves.forPreset(preset)
      await queue.flush()
      if (queue.dirty || queue.error !== null) {
        setError(t('syncSaveFirst'))
        return
      }
      const maps = unwrap(await remote.getPolicyChoices(preset), 'capabilityPolicy.getPolicyChoices')
      setExported(createPolicySnapshot({
        pluginVersion: PLUGIN_VERSION,
        mode: preset,
        choices: maps,
        mandatoryTools: mandatoryTools(),
      }))
    } catch (failure) {
      setError(describeError(failure, t))
    } finally {
      setBusy(false)
    }
  }

  const openImport = () => {
    setOpen('import')
    setImportText('')
    setFileName('')
    setPreview(null)
    setError('')
    setStatus('')
  }

  const close = () => {
    if (!busy) setOpen(null)
  }

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setError('')
    setStatus('')
    setPreview(null)
    setImportText('')
    setFileName(file.name)
    setBusy(true)
    try {
      // Limit the file before reading it; the parser also caps pasted text.
      if (file.size > 4 * POLICY_SNAPSHOT_MAX_CHARS) {
        setError(t('policyErrorTooLarge'))
        return
      }
      const text = await file.text()
      if (text.length > POLICY_SNAPSHOT_MAX_CHARS) {
        setError(t('policyErrorTooLarge'))
        return
      }
      setImportText(text)
    } catch {
      setError(t('policyFileReadFailed'))
    } finally {
      input.value = ''
      setBusy(false)
    }
  }

  const validateImport = async () => {
    setBusy(true)
    setError('')
    setStatus('')
    setPreview(null)
    try {
      const mandatory = mandatoryTools()
      const snapshot = parsePolicySnapshot(importText, preset, { mandatoryTools: mandatory })
      setPreview({ snapshot, choices: snapshotToChoices(snapshot, { mandatoryTools: mandatory }) })
    } catch (failure) {
      setError(describeError(failure, t))
    } finally {
      setBusy(false)
    }
  }

  const confirmImport = async () => {
    if (preview === null || preview.snapshot.mode !== preset || preview.choices.length === 0) return
    setBusy(true)
    setError('')
    try {
      // Never layer an import on top of unsaved tier edits: retry those first.
      await saves.flush()
      if (saves.dirty || saves.failures.length > 0) {
        setError(t('syncSaveFirst'))
        return
      }
      const queue = saves.forPreset(preset)
      queue.enqueue(preview.choices)
      await queue.flush()
      if (queue.error !== null) {
        setError(queue.error instanceof Error ? queue.error.message : String(queue.error))
        return
      }
      setStatus(t('policyImportDone', { count: preview.choices.length, mode: modeLabel }))
      setPreview(null)
      setImportText('')
      setOpen(null)
    } catch (failure) {
      setError(describeError(failure, t))
    } finally {
      setBusy(false)
    }
  }

  const copyExport = async () => {
    if (exported === null) return
    setError('')
    try {
      const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
      if (!clipboard || typeof clipboard.writeText !== 'function') throw new Error('clipboard unavailable')
      await clipboard.writeText(serializePolicySnapshot(exported))
      setStatus(t('policyCopyDone'))
    } catch {
      setError(t('policyCopyFailed'))
    }
  }

  const exportText = exported === null ? '' : serializePolicySnapshot(exported)

  return (
    <>
      <button type="button" className="mc-text-btn" onClick={() => void openExport()}>{t('policyExport')}</button>
      <button type="button" className="mc-text-btn" onClick={openImport}>{t('policyImport')}</button>
      {status !== '' && open !== 'export' && <span className="mc-transfer-inline-status" role="status">{status}</span>}
      {open === 'export' && (
        <dialog
          ref={dialogRef}
          className="mc-sync-dialog mc-policy-dialog mc-transfer-dialog"
          aria-labelledby="mc-policy-export-title"
          onCancel={event => { if (busy) event.preventDefault(); else setOpen(null) }}
        >
          <div className="mc-transfer-header">
            <h2 id="mc-policy-export-title">{t('policyExportTitle', { mode: modeLabel })}</h2>
            <button type="button" className="mc-transfer-close" disabled={busy} onClick={close}>{t('previewClose')}</button>
          </div>
          <div className="mc-transfer-body">
            {busy && exported === null && <p className="mc-empty">{t('policyExportLoading')}</p>}
            {exported !== null && (
              <>
                <p className="mc-transfer-summary">
                  {t('policyExportSummary', {
                    mode: modeLabel,
                    tools: Object.keys(exported.choices.tools).length,
                    skills: Object.keys(exported.choices.skills).length,
                  })}
                </p>
                <details className="mc-transfer-json">
                  <summary>{t('policyExportContent')}</summary>
                  <textarea
                    className="mc-policy-text"
                    readOnly
                    rows={10}
                    value={exportText}
                    aria-label={t('policyExportContent')}
                    onFocus={event => event.currentTarget.select()}
                  />
                </details>
              </>
            )}
            {error !== '' && <p className="mc-error" role="alert">{error}</p>}
            {status !== '' && <p className="mc-transfer-copy-status" role="status">{status}</p>}
          </div>
          <div className="mc-transfer-footer">
            <button type="button" className="mc-transfer-secondary" disabled={busy || exported === null} onClick={() => void copyExport()}>{t('policyCopy')}</button>
            <button type="button" className="mc-transfer-primary" disabled={busy || exported === null} onClick={() => downloadJson(exportFilename(preset), exportText)}>{t('policyDownload')}</button>
          </div>
        </dialog>
      )}
      {open === 'import' && (
        <dialog
          ref={dialogRef}
          className="mc-sync-dialog mc-policy-dialog mc-transfer-dialog"
          aria-labelledby="mc-policy-import-title"
          onCancel={event => { if (busy) event.preventDefault(); else setOpen(null) }}
        >
          <div className="mc-transfer-header">
            <h2 id="mc-policy-import-title">{t('policyImportTitle', { mode: modeLabel })}</h2>
            <button type="button" className="mc-transfer-close" disabled={busy} onClick={close}>{t('previewClose')}</button>
            <p>{t('policyImportHelp')}</p>
          </div>
          <fieldset disabled={busy}>
            <TransferFileField id="mc-policy-import-file" label={t('policyImportFile')}
              fileName={fileName} emptyLabel={t('transferNoFile')} onChange={event => void readFile(event)} />
            <label className="mc-policy-field">
              {t('policyImportText')}
              <textarea
                className="mc-policy-text"
                rows={10}
                value={importText}
                placeholder={t('policyImportPlaceholder')}
                aria-label={t('policyImportText')}
                onChange={event => {
                  setImportText(event.currentTarget.value)
                  setFileName('')
                  setPreview(null)
                  setError('')
                  setStatus('')
                }}
              />
            </label>
            {preview !== null && (
              <div className="mc-policy-preview">
                {preview.choices.length === 0 ? (
                  <p>{t('policyImportEmpty')}</p>
                ) : (
                  <>
                    <p>
                      {t('policyImportPreview', {
                        mode: modeLabel,
                        tools: preview.choices.filter(choice => choice.kind === 'tools').length,
                        skills: preview.choices.filter(choice => choice.kind === 'skills').length,
                      })}
                    </p>
                    <p className="mc-source">{t('policyImportMergeNote')}</p>
                    <details>
                      <summary>{t('policyImportDetails')}</summary>
                      <ul>
                        {preview.choices.map(choice => (
                          <li key={`${choice.kind}:${choice.id}`}>
                            {choice.kind === 'tools' ? t('toolsGroup') : t('skillsGroup')} · {choice.id}: {t(choice.tier)}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </>
                )}
              </div>
            )}
            {busy && preview !== null && <p className="mc-source" role="status">{t('policyImporting')}</p>}
          </fieldset>
          {error !== '' && <p className="mc-error mc-transfer-error" role="alert">{error}</p>}
          <div className="mc-transfer-footer">
            <button type="button" className="mc-transfer-secondary" disabled={busy || importText.trim().length === 0} onClick={() => void validateImport()}>{t('policyValidate')}</button>
            <button type="button" className="mc-transfer-primary" disabled={busy || preview === null || preview.snapshot.mode !== preset || preview.choices.length === 0} onClick={() => void confirmImport()}>{t('policyImportConfirm')}</button>
          </div>
        </dialog>
      )}
    </>
  )
}
