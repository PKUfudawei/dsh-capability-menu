import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  SEARCH_SETTINGS_MAX_CHARS,
  SearchSettingsSnapshotError,
  createSearchSettingsSnapshot,
  parseSearchSettingsSnapshot,
  serializeSearchSettingsSnapshot,
  type SearchSettingsData,
  type SearchSettingsSnapshot,
} from '../search-settings-snapshot.ts'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import { unwrap, type CapabilityPolicyRemote } from './catalog-client.ts'
import { downloadJson } from './PolicyTransfer.tsx'
import { TransferFileField } from './TransferFileField.tsx'

function describeError(failure: unknown, t: CapabilitySectionInjected['t']): string {
  if (failure instanceof SearchSettingsSnapshotError) {
    if (failure.code === 'too-large') return t('searchTransferTooLarge')
    if (failure.code === 'invalid-limit') return t('searchTransferInvalidLimit')
    if (failure.code === 'invalid-description') return t('searchTransferInvalidDescription', { id: failure.detail })
    return t('searchTransferInvalidFile')
  }
  const message = failure instanceof Error ? failure.message : String(failure)
  if (/HTTP 404/.test(message) && /capabilityPolicy\/(getSearchSettings|importSearchSettings)/.test(message)) {
    return t('searchHostRestart')
  }
  return message
}

export function SearchSettingsTransfer({ remote, t, onImported }: {
  remote: CapabilityPolicyRemote
  t: CapabilitySectionInjected['t']
  onImported: () => void
}) {
  const [open, setOpen] = useState<'export' | 'import' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [exported, setExported] = useState<SearchSettingsSnapshot | null>(null)
  const [preview, setPreview] = useState<{ snapshot: SearchSettingsSnapshot; before: SearchSettingsData } | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (open !== null) dialog.current?.showModal() }, [open])

  const exportSettings = async () => {
    setOpen('export')
    setError('')
    setText('')
    setExported(null)
    setBusy(true)
    try {
      const data = unwrap(await remote.getSearchSettings(), 'capabilityPolicy.getSearchSettings')
      const snapshot = createSearchSettingsSnapshot(data)
      setExported(snapshot)
      setText(serializeSearchSettingsSnapshot(snapshot))
    } catch (failure) { setError(describeError(failure, t)) }
    finally { setBusy(false) }
  }
  const importSettings = () => { setOpen('import'); setText(''); setFileName(''); setPreview(null); setError('') }
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setPreview(null)
    setError('')
    setText('')
    setFileName(file.name)
    setBusy(true)
    try {
      if (file.size > 4 * SEARCH_SETTINGS_MAX_CHARS) throw new Error(t('searchTransferTooLarge'))
      const content = await file.text()
      if (content.length > SEARCH_SETTINGS_MAX_CHARS) throw new Error(t('searchTransferTooLarge'))
      setText(content)
    } catch (failure) { setError(describeError(failure, t)) }
    finally { input.value = ''; setBusy(false) }
  }
  const validateImport = async () => {
    setBusy(true)
    setError('')
    setPreview(null)
    try {
      const snapshot = parseSearchSettingsSnapshot(text)
      const before = unwrap(await remote.getSearchSettings(), 'capabilityPolicy.getSearchSettings')
      const combined = { ...before.descriptions, ...snapshot.descriptions }
      const tooLong = Object.entries(combined).find(([, description]) => description.length > snapshot.summaryMaxChars)
      if (tooLong) throw new Error(t('searchTransferLimitConflict', { id: tooLong[0] }))
      setPreview({ snapshot, before })
    } catch (failure) { setError(describeError(failure, t)) }
    finally { setBusy(false) }
  }
  const confirmImport = async () => {
    if (!preview) return
    setBusy(true)
    setError('')
    try {
      const now = unwrap(await remote.getSearchSettings(), 'capabilityPolicy.getSearchSettings')
      if (JSON.stringify(now) !== JSON.stringify(preview.before)) throw new Error(t('searchTransferChanged'))
      unwrap(await remote.importSearchSettings({
        summaryMaxChars: preview.snapshot.summaryMaxChars,
        descriptions: preview.snapshot.descriptions,
      }), 'capabilityPolicy.importSearchSettings')
      setOpen(null)
      onImported()
    } catch (failure) { setError(describeError(failure, t)) }
    finally { setBusy(false) }
  }
  const added = preview ? Object.keys(preview.snapshot.descriptions).filter(key => !Object.hasOwn(preview.before.descriptions, key)).length : 0
  const overwritten = preview ? Object.keys(preview.snapshot.descriptions).filter(key => Object.hasOwn(preview.before.descriptions, key) && preview.before.descriptions[key] !== preview.snapshot.descriptions[key]).length : 0
  return <>
    <button type="button" className="mc-text-btn" onClick={() => void exportSettings()}>{t('searchExport')}</button>
    <button type="button" className="mc-text-btn" onClick={importSettings}>{t('searchImport')}</button>
    {open && <dialog ref={dialog} className="mc-sync-dialog mc-policy-dialog mc-transfer-dialog"
      aria-label={t(open === 'export' ? 'searchExport' : 'searchImport')}
      onCancel={event => { if (busy) event.preventDefault(); else setOpen(null) }}>
      <div className="mc-transfer-header">
        <h2>{t(open === 'export' ? 'searchExport' : 'searchImport')}</h2>
        <button type="button" className="mc-transfer-close" disabled={busy} onClick={() => setOpen(null)}>{t('previewClose')}</button>
        {open === 'import' && <p>{t('searchImportHelp')}</p>}
      </div>
      <fieldset className="mc-transfer-body" disabled={busy}>
        {open === 'export' ? <>
          {busy && <p className="mc-empty">{t('searchExportLoading')}</p>}
          {exported && <>
            <p className="mc-transfer-summary">{t('searchExportSummary', {
              count: Object.keys(exported.descriptions).length, limit: exported.summaryMaxChars,
            })}</p>
            <details className="mc-transfer-json">
              <summary>{t('searchExportContent')}</summary>
              <textarea className="mc-policy-text" rows={10} value={text} readOnly
                aria-label={t('searchExportContent')} onFocus={event => event.currentTarget.select()} />
            </details>
          </>}
        </> : <>
          <TransferFileField id="mc-search-import-file" label={t('policyImportFile')}
            fileName={fileName} emptyLabel={t('transferNoFile')} onChange={event => void readFile(event)} />
          <label className="mc-policy-field">{t('searchImportContent')}
            <textarea className="mc-policy-text" rows={9} value={text}
              onChange={event => { setText(event.currentTarget.value); setFileName(''); setPreview(null); setError('') }} />
          </label>
          {preview && <p className="mc-transfer-summary">{t('searchTransferPreview', {
            added, overwritten, limit: preview.snapshot.summaryMaxChars,
          })}</p>}
        </>}
        {error && <p className="mc-error" role="alert">{error}</p>}
      </fieldset>
      <div className="mc-transfer-footer">
        {open === 'export' ? <>
          <button type="button" className="mc-transfer-secondary" disabled={busy || !exported} onClick={() => {
            void (async () => {
              try {
                if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) throw new Error(t('policyCopyFailed'))
                await navigator.clipboard.writeText(text)
              } catch (failure) { setError(describeError(failure, t)) }
            })()
          }}>{t('policyCopy')}</button>
          <button type="button" className="mc-transfer-primary" disabled={busy || !exported} onClick={() => downloadJson('capability-menu-search-settings.json', text)}>{t('policyDownload')}</button>
        </> : <>
          <button type="button" className="mc-transfer-secondary" disabled={busy || !text.trim()} onClick={() => void validateImport()}>{t('policyValidate')}</button>
          <button type="button" className="mc-transfer-primary" disabled={busy || !preview} onClick={() => void confirmImport()}>{t('policyImportConfirm')}</button>
        </>}
      </div>
    </dialog>}
  </>
}
