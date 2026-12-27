import { useState } from 'react'
import { useAuth } from '../../auth/useAuth'
import type { StaffAddress } from '../address'
import { useExamples } from '../examples'
import { useFormat } from '../format'
import { useStaffT } from '../messages'
import { useStudyT } from '../messages/study'
import { Alert, Loading, Table, TimeZoneNote } from '../parts'
import { SECONDARY, TD, TH } from '../ui'
import { useLoad, useRefusal } from '../useLoad'
import { listTrash, recoverDocument, type DeletedDocument } from './api'
import { readList } from './list'
import { Pager, TitleCell } from './listing'

const DAY = 24 * 60 * 60 * 1000

/** Participants' deleted documents. Administrators recover them without seeing their text. */
export function TrashTab({ address }: { address: StaffAddress }) {
  const { trash: t, document: labels, table } = useStudyT()
  const { cancel } = useStaffT().common
  const { moment, number } = useFormat()
  const { accessToken } = useAuth()
  const refused = useRefusal()
  const examples = useExamples()
  const { page } = readList(address, ['deleted'], 'deleted')
  // With the time it was read, to count the days left.
  const found = useLoad(`trash ${page}`, async (token, examples) => ({
    ...(await listTrash(token, examples, page)),
    readAt: Date.now(),
  }))
  const [asking, setAsking] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null)

  const recover = async (document: DeletedDocument) => {
    setBusy(true)
    try {
      await recoverDocument(accessToken, document.id)
      setOutcome({ ok: true, text: t.done(document.participant_code) })
    } catch (error) {
      refused(error)
      setOutcome({ ok: false, text: t.failed })
    }
    setBusy(false)
    setAsking(null)
    found.reload()
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.title}</h2>
      <p className="max-w-prose text-ink-2">{t.intro}</p>
      {outcome &&
        (outcome.ok ? (
          <p role="status" className="rounded-xl bg-accent-soft px-4 py-3">
            {outcome.text}
          </p>
        ) : (
          <Alert>{outcome.text}</Alert>
        ))}
      <Loading from={found}>
        {({ documents, total, page_size, readAt }) => (
          <div className="flex flex-col gap-3">
            {documents.length === 0 ? (
              <p className="text-ink-2">{t.empty}</p>
            ) : (
              <Table label={t.title}>
                <thead>
                  <tr>
                    <th className={TH}>{t.deleted}</th>
                    <th className={TH}>{table.participant}</th>
                    <th className={TH}>{labels.title}</th>
                    <th className={TH}>{table.created}</th>
                    <th className={`${TH} text-right`}>{table.recordings}</th>
                    <th className={`${TH} text-right`}>{table.minutes}</th>
                    <th className={`${TH} text-right`}>{t.left}</th>
                    <th className={TH}>
                      <span className="sr-only">{t.recover}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((row) => {
                    const left = (Date.parse(row.erased_at) - readAt) / DAY
                    return (
                      <tr key={row.id}>
                        <td className={`${TD} whitespace-nowrap`}>{moment(row.deleted_at)}</td>
                        <td className={`${TD} whitespace-nowrap`}>{row.participant_code}</td>
                        <TitleCell title={row.title} />
                        <td className={`${TD} whitespace-nowrap`}>{moment(row.created_at)}</td>
                        <td className={`${TD} text-right tabular-nums`}>
                          {number(row.recordings)}
                        </td>
                        <td className={`${TD} text-right tabular-nums`}>
                          {number(row.speech_ms / 60_000, 1)}
                        </td>
                        <td className={`${TD} text-right tabular-nums`}>
                          {left >= 1 ? number(Math.ceil(left)) : t.today}
                        </td>
                        <td className={`${TD} text-right`}>
                          {examples ? null : asking === row.id ? (
                            <div
                              role="alertdialog"
                              aria-label={t.recover}
                              aria-describedby="recover-ask"
                              onKeyDown={(event) => event.key === 'Escape' && setAsking(null)}
                              className="flex flex-wrap items-center justify-end gap-2"
                            >
                              <span id="recover-ask">{t.confirm(row.participant_code)}</span>
                              <button
                                type="button"
                                autoFocus
                                onClick={() => setAsking(null)}
                                className={SECONDARY}
                              >
                                {cancel}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void recover(row)}
                                className={SECONDARY}
                              >
                                {t.recover}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={t.recoverOf(row.participant_code, moment(row.deleted_at))}
                              onClick={() => setAsking(row.id)}
                              className={SECONDARY}
                            >
                              {t.recover}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            )}
            <Pager address={address} page={page} size={page_size} total={total} />
            {documents.length > 0 && <TimeZoneNote />}
          </div>
        )}
      </Loading>
    </div>
  )
}
