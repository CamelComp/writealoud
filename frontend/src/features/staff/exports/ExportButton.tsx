import { Download, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { useContext, useRef, useState } from 'react'
import { LocaleContext } from '../../../app/i18n'
import { useAuth } from '../../auth/useAuth'
import { useAccess } from '../access'
import type { StaffAddress } from '../address'
import { useExamples } from '../examples'
import { useFormat } from '../format'
import { useExportT } from '../messages/exports'
import { Alert, Loading, Table } from '../parts'
import { readFilters, sharedFilters } from '../study/filters'
import { FIELD, LABEL, SECONDARY, TD, TH } from '../ui'
import { useLoad, useRefusal } from '../useLoad'
import {
  TABLES,
  WITH_TEXTS,
  countRows,
  downloadTable,
  saveFile,
  type Separator,
  type Table as TableName,
} from './api'

/** Opens the export of what the page's filters let through, for who may export. */
export function ExportButton({ address }: { address: StaffAddress }) {
  const t = useExportT()
  const { can } = useAccess()
  const dialog = useRef<HTMLDialogElement>(null)
  // Stays once opened: closing the panel does not lose how a download ended.
  const [opened, setOpened] = useState(false)
  if (!can('export_data')) return null
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpened(true)
          dialog.current?.showModal()
        }}
        className={SECONDARY}
      >
        <Download aria-hidden className="size-4" />
        {t.open}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="export-title"
        // A click on the backdrop lands on the dialog itself, outside its content.
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl border-l border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/30"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 id="export-title" className="text-lg font-semibold">
              {t.title}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={t.close}
              className="grid size-9 place-items-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-6">
            {opened && <ExportFiles address={address} />}
          </div>
        </div>
      </dialog>
    </>
  )
}

/** The study as CSV files: how many rows each has, and the download. */
function ExportFiles({ address }: { address: StaffAddress }) {
  const t = useExportT()
  const locale = useContext(LocaleContext)
  const { accessToken } = useAuth()
  const { number } = useFormat()
  const refused = useRefusal()
  const examples = useExamples()
  const filters = readFilters(address.filters)
  const counts = useLoad(`exports ${sharedFilters(address.filters)}`, (token, examples) =>
    countRows(token, examples, filters),
  )
  // Excel in French and Portuguese splits columns at semicolons.
  const [separator, setSeparator] = useState<Separator>(locale === 'en' ? 'comma' : 'semicolon')
  const [texts, setTexts] = useState(false)
  const [busy, setBusy] = useState<TableName | null>(null)
  const [result, setResult] = useState<{ table: TableName; failed: boolean } | null>(null)

  const download = async (table: TableName) => {
    setBusy(table)
    setResult(null)
    const withTexts = texts && WITH_TEXTS.includes(table)
    try {
      const file = await downloadTable(accessToken, examples, filters, table, separator, withTexts)
      const day = new Date().toISOString().slice(0, 10)
      saveFile(
        file,
        `writealoud-${examples ? 'demo-' : ''}${table}${withTexts ? '-with-texts' : ''}-${day}.csv`,
      )
      setResult({ table, failed: false })
    } catch (error) {
      refused(error)
      setResult({ table, failed: true })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-prose text-ink-2">{t.intro}</p>
      <div className="flex flex-col gap-3">
        <label className={`${LABEL} max-w-full self-start`}>
          {t.separator}
          <select
            value={separator}
            onChange={(event) => setSeparator(event.target.value as Separator)}
            className={`${FIELD} w-full`}
          >
            <option value="comma">{t.comma}</option>
            <option value="semicolon">{t.semicolon}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-start text-sm font-medium text-ink-2">
          <input
            type="checkbox"
            checked={texts}
            onChange={(event) => setTexts(event.target.checked)}
            aria-describedby="texts-warning"
            className="size-4 accent-accent"
          />
          {t.texts}
        </label>
        <p
          id="texts-warning"
          className={`flex max-w-prose items-start gap-2 text-sm ${
            texts ? 'font-semibold text-danger-ink' : 'text-ink-2'
          }`}
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t.warning}
        </p>
      </div>
      <Loading from={counts}>
        {(rows) => (
          <Table label={t.title}>
            <thead>
              <tr>
                <th className={TH}>{t.file}</th>
                <th className={`${TH} text-right`}>{t.rows}</th>
                <th className={TH}>
                  <span className="sr-only">{t.download}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {TABLES.map((table) => (
                <tr key={table}>
                  <td className={TD}>
                    <span className="font-semibold">{t.tables[table].name}</span>
                    <span className="block text-ink-2">{t.tables[table].what}</span>
                  </td>
                  <td className={`${TD} text-right tabular-nums`}>{number(rows[table])}</td>
                  <td className={`${TD} text-right`}>
                    <button
                      type="button"
                      disabled={busy !== null || counts.loading}
                      onClick={() => void download(table)}
                      aria-label={t.downloadOf(t.tables[table].name)}
                      className={SECONDARY}
                    >
                      {busy === table ? (
                        <LoaderCircle
                          aria-hidden
                          className="size-4 animate-spin motion-reduce:animate-none"
                        />
                      ) : (
                        <Download aria-hidden className="size-4" />
                      )}
                      {t.download}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Loading>
      {result?.failed && <Alert>{t.failed(t.tables[result.table].name)}</Alert>}
      <p role="status" className="text-ink-2">
        {busy && t.preparing(t.tables[busy].name)}
        {result && !result.failed && t.done(t.tables[result.table].name)}
      </p>
    </div>
  )
}
