import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { ProgressBar } from '@/components/ui/display'
import { Badge } from '@/components/ui/StatusBadge'
import { formatDate } from '@/lib/dates'
import { formatNaira, type Kobo } from '@/lib/money'
import { SEASON_STATUS_LABELS, SEASON_STATUS_TONES } from '@/lib/thrift'
import type { IsoDate, SeasonSummary, ThriftPayout } from '@/types'

/**
 * Everyone on a seasonal thrift plan or a target savings plan: who is paid up, who is behind,
 * and how many packages to prepare.
 */
export function PlanMembersDialog({
  name,
  collectionDate,
  target,
  payout,
  packageItems,
  data,
  error,
  emptyText,
  onClose,
}: {
  name: string
  collectionDate: IsoDate
  target: Kobo
  payout: ThriftPayout
  packageItems: string[]
  data: SeasonSummary<unknown> | undefined
  error: unknown
  emptyText: string
  onClose: () => void
}) {
  const package_ = payout === 'package'
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`${name} members`}
      description={`Collection from ${formatDate(collectionDate)}. Each member saves ${formatNaira(target)}.`}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      {error ? (
        <Alert tone="danger">The members could not be loaded. Close this and try again.</Alert>
      ) : !data ? (
        <p className="text-ink-2 text-sm">Loading members…</p>
      ) : (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-[1fr_1fr_1fr_1.5fr]">
            {[
              [package_ ? 'Packages to prepare' : 'Members to pay', data.totals.packages],
              ['Paid up', data.totals.paidUp],
              ['Behind', data.totals.behind],
              ['Saved so far', formatNaira(data.totals.saved)],
            ].map(([label, value]) => (
              <div key={String(label)} className="border-rule min-w-0 rounded border px-3 py-2">
                <dt className="text-ink-2 text-xs">{label}</dt>
                <dd className="tabular text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {package_ && packageItems.length > 0 && (
            <p className="text-ink-2 text-sm">
              <span className="text-ink font-medium">Each package: </span>
              {packageItems.join(', ')}.
            </p>
          )}
          {data.members.length === 0 ? (
            <p className="text-ink-2 text-sm">{emptyText}</p>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Members of {name}</caption>
              <thead>
                <tr className="text-ink-2 border-rule border-b text-left text-xs">
                  <th className="py-2 font-medium">Member</th>
                  <th className="py-2 font-medium">Paid</th>
                  <th className="py-2 text-right font-medium">Behind</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.accountId} className="border-rule border-b last:border-0">
                    <td className="py-2">
                      <span className="font-medium">{m.customerName}</span>
                      <span className="text-ink-2 block font-mono text-xs">{m.accountNumber}</span>
                    </td>
                    <td className="w-40 py-2">
                      {m.season?.status === 'collected' ? (
                        <span className="text-ink-2 text-xs">
                          {package_ ? 'Package collected' : 'Paid out'}
                        </span>
                      ) : (
                        m.season && (
                          <>
                            <ProgressBar
                              value={m.season.amountPaid}
                              max={m.season.target}
                              label={`${m.customerName} has paid`}
                            />
                            <span className="tabular text-ink-2 text-xs">
                              {formatNaira(m.season.amountPaid)}
                            </span>
                          </>
                        )
                      )}
                    </td>
                    <td className="tabular py-2 text-right">
                      {m.season && m.season.behind > 0 ? formatNaira(m.season.behind) : '—'}
                    </td>
                    <td className="py-2 text-right">
                      {m.season && (
                        <Badge tone={SEASON_STATUS_TONES[m.season.status]}>
                          {SEASON_STATUS_LABELS[m.season.status]}
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </Dialog>
  )
}
