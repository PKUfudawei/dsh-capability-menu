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

function describeError(failure: unknown, t: CapabilitySectionInjected['t']): string {
  if (failure instanceof SearchSettingsSnapshotError) {
    if (failure.code === 'too-large') return t('searchTransferTooLarge')
    if (failure.code === 'invalid-limit') return t('searchTransferInvalidLimit')
    if (failure.code === 'invalid-description') return t('searchTransferInvalidDescription', { id: failure.detail })
    return t('searchTransferInvalidFile')
  }
  return failure instanceof Error ? failure.message : String(failure)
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
  const [preview, setPreview] = useState<{ snapshot: SearchSettingsSnapshot; before: SearchSettingsData } | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (open !== null) dialog.current?.showModal() }, [open])

  const exportSettings = async () => {
    setOpen('export')
    setError('')
    setText('')
    setBusy(true)
    try {
      const data = unwrap(await remote.getSearchSettings(), 'capabilityPolicy.getSearchSettings')
      setText(serializeSearchSettingsSnapshot(createSearchSettingsSnapshot(data)))
    } catch (failure) { setError(describeError(failure, t)) }
    finally { setBusy(false) }
  }
  const importSettings = () => { setOpen('import'); setText(''); setPreview(null); setError('') }
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setPreview(null)
    setError('')
    setText('')
    try {
      if (file.size > 4 * SEARCH_SETTINGS_MAX_CHARS) throw new Error(t('searchTransferTooLarge'))
      const content = await file.text()
      if (content.length > SEARCH_SETTINGS_MAX_CHARS) throw new Error(t('searchTransferTooLarge'))
      setText(content)
    } catch (failure) { setError(describeError(failure, t)) }
    finally { input.value = '' }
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
    <div className="mc-heading-actions">
      <button type="button" className="mc-text-btn" onClick={() => void exportSettings()}>{t('searchExport')}</button>
      <button type="button" className="mc-text-btn" onClick={importSettings}>{t('searchImport')}</button>
    </div>
    {open && <dialog ref={dialog} className="mc-sync-dialog mc-policy-dialog"
      aria-label={t(open === 'export' ? 'searchExport' : 'searchImport')}
      onCancel={event => { if (busy) event.preventDefault(); else setOpen(null) }}>
      <h2>{t(open === 'export' ? 'searchExport' : 'searchImport')}</h2>
      <p>{t(open === 'export' ? 'searchExportHelp' : 'searchImportHelp')}</p>
      {open === 'import' && <label className="mc-policy-field">{t('policyImportFile')}
        <input type="file" accept=".json,application/json" onChange={event => void readFile(event)} />
      </label>}
      <label className="mc-policy-field">{t(open === 'export' ? 'searchExportContent' : 'searchImportContent')}
        <textarea className="mc-policy-text" rows={12} value={text} readOnly={open === 'export'}
          onChange={event => { setText(event.currentTarget.value); setPreview(null); setError('') }} />
      </label>
      {preview && <p className="mc-source">{t('searchTransferPreview', {
        added, overwritten, limit: preview.snapshot.summaryMaxChars,
      })}</p>}
      {error && <p className="mc-error" role="alert">{error}</p>}
      <div className="mc-heading-actions">
        <button type="button" disabled={busy} onClick={() => setOpen(null)}>{t('previewClose')}</button>
        {open === 'export' ? <>
          <button type="button" disabled={busy || !text} onClick={() => {
            void (async () => {
              try {
                if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) throw new Error(t('policyCopyFailed'))
                await navigator.clipboard.writeText(text)
              } catch (failure) { setError(describeError(failure, t)) }
            })()
          }}>{t('policyCopy')}</button>
          <button type="button" disabled={busy || !text} onClick={() => downloadJson('capability-menu-search-settings.json', text)}>{t('policyDownload')}</button>
        </> : <>
          <button type="button" disabled={busy || !text.trim()} onClick={() => void validateImport()}>{t('policyValidate')}</button>
          <button type="button" disabled={busy || !preview} onClick={() => void confirmImport()}>{t('policyImportConfirm')}</button>
        </>}
      </div>
    </dialog>}
  </>
}
