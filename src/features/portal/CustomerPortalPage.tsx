import { useEffect, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  HandCoins,
  Lock,
  PiggyBank,
  Target,
} from 'lucide-react'
import { isApiError } from '@/api/client'
import {
  portalApi,
  type PortalAccount,
  type PortalLoan,
  type PortalSeason,
  type PortalSummary,
} from '@/api/portal'
import { TextInput } from '@/components/form/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { LogoMark } from '@/components/ui/Logo'
import { Spinner } from '@/components/ui/Spinner'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/dates'
import { formatNaira, kobo, parseDecimal } from '@/lib/money'

/**
 * A customer's own view of their accounts: ems.entacrest.com/c/<token>, opened with the last
 * 4 digits of their phone number. Read-only. The pass lasts 2 hours and is kept only for this
 * browser tab, so a shared phone doesn't stay signed in.
 */
export function CustomerPortalPage() {
  const { token = '' } = useParams()
  const storeKey = `ems.portal.${token}`
  const [session, setSession] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(storeKey)
    } catch {
      return null
    }
  })
  const keep = (value: string | null) => {
    try {
      if (value) window.sessionStorage.setItem(storeKey, value)
      else window.sessionStorage.removeItem(storeKey)
    } catch {
      // Private browsing: the pass simply isn't remembered.
    }
    setSession(value)
  }

  const opened = useQuery({
    queryKey: ['portal', token],
    queryFn: () => portalApi.open(token),
    retry: false,
  })
  useDocumentTitle(opened.data ? `${opened.data.business.name} · Your accounts` : 'Your accounts')

  if (opened.isPending)
    return (
      <Shell>
        <Loading />
      </Shell>
    )
  if (opened.isError)
    return (
      <Shell>
        <Card>
          <h1 className="text-lg font-semibold">This link doesn’t work</h1>
          <p className="text-ink-2 mt-2 text-sm">
            {isApiError(opened.error)
              ? opened.error.message
              : 'Check your connection and try again.'}
          </p>
        </Card>
      </Shell>
    )

  const business = opened.data.business
  return (
    <Shell business={business.name} onSignOut={session ? () => keep(null) : undefined}>
      {session ? (
        <Accounts token={token} session={session} onLockedOut={() => keep(null)} />
      ) : (
        <PhoneCheck
          token={token}
          firstName={opened.data.firstName}
          business={business.name}
          onUnlocked={keep}
        />
      )}
    </Shell>
  )
}

function Shell({
  business,
  onSignOut,
  children,
}: {
  business?: string
  onSignOut?: () => void
  children: React.ReactNode
}) {
  return (
    <div className="bg-paper text-ink min-h-dvh">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <p className="truncate font-semibold">{business ?? 'Your accounts'}</p>
            <p className="text-xs text-white/70">Your savings, thrift and loans</p>
          </div>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="shrink-0 rounded border border-white/30 px-3 py-1.5 text-sm hover:bg-white/10"
            >
              Close
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-6">{children}</main>
      <footer className="text-ink-3 mx-auto flex max-w-2xl items-center justify-center gap-2 px-4 pb-8 text-xs">
        <LogoMark className="size-4" /> Powered by EMS from Entacrest
      </footer>
    </div>
  )
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('border-rule bg-surface rounded-lg border p-5', className)}>
      {children}
    </section>
  )
}

function Loading() {
  return (
    <p className="text-ink-2 flex items-center justify-center gap-2 py-16 text-sm" role="status">
      <Spinner /> Loading…
    </p>
  )
}

function PhoneCheck({
  token,
  firstName,
  business,
  onUnlocked,
}: {
  token: string
  firstName: string
  business: string
  onUnlocked: (session: string) => void
}) {
  const [digits, setDigits] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{4}$/.test(digits)) {
      setError('Enter the last 4 digits of your phone number.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      onUnlocked((await portalApi.unlock(token, digits)).session)
    } catch (err) {
      setError(
        isApiError(err)
          ? (err.fieldErrors.phoneLast4?.join(' ') ?? err.message)
          : 'Check your connection and try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mt-6">
      <div className="bg-ledger-tint text-ledger flex size-11 items-center justify-center rounded-full">
        <Lock className="size-5" aria-hidden />
      </div>
      <h1 className="mt-4 text-xl font-semibold">Hello {firstName}</h1>
      <p className="text-ink-2 mt-1 text-sm">
        To see your accounts with {business}, enter the last 4 digits of the phone number they have
        for you.
      </p>
      <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-4">
        <TextInput
          label="Last 4 digits of your phone number"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={digits}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').slice(0, 4))}
          error={error ?? undefined}
          className="tabular text-lg tracking-widest"
          autoFocus
        />
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          See my accounts
        </Button>
      </form>
      <p className="text-ink-3 mt-4 text-xs">This page is private to you. Don’t share your link.</p>
    </Card>
  )
}

const money = (v: string | null) => (v === null ? '—' : formatNaira(parseDecimal(v)))
const TYPE: Record<PortalAccount['type'], string> = {
  savings: 'Savings',
  target: 'Target savings',
  thrift: 'Thrift',
}

function Accounts({
  token,
  session,
  onLockedOut,
}: {
  token: string
  session: string
  onLockedOut: () => void
}) {
  const summary = useQuery({
    queryKey: ['portal', token, 'summary', session],
    queryFn: () => portalApi.summary(token, session),
    retry: false,
  })
  // The pass ran out (or the link was reset): ask for the phone digits again.
  const lockedOut = summary.isError && isApiError(summary.error) && summary.error.status === 401
  useEffect(() => {
    if (lockedOut) onLockedOut()
  }, [lockedOut, onLockedOut])
  if (summary.isPending || lockedOut) return <Loading />
  if (summary.isError) {
    return (
      <Alert tone="danger">
        {isApiError(summary.error) ? summary.error.message : 'Couldn’t load your accounts.'}
      </Alert>
    )
  }
  const s = summary.data
  return (
    <>
      <div>
        <h1 className="text-xl font-semibold">
          {s.customer.firstName} {s.customer.lastName}
        </h1>
        <p className="text-ink-3 text-sm">Customer number {s.customer.customerNumber}</p>
      </div>
      {s.accounts.length === 0 && s.loans.length === 0 && (
        <Card>
          <p className="text-ink-2 text-sm">You don’t have any open accounts yet.</p>
        </Card>
      )}
      {s.accounts.map((a) => (
        <AccountCard key={a.id} account={a} />
      ))}
      {s.loans.map((l) => (
        <LoanCard key={l.id} loan={l} />
      ))}
      <Transactions token={token} session={session} summary={s} />
      {s.business.phone && (
        <p className="text-ink-2 text-center text-sm">
          Something not right? Call {s.business.name} on{' '}
          <a
            href={`tel:${s.business.phone}`}
            className="text-ink font-medium underline underline-offset-2"
          >
            {s.business.phone}
          </a>
          .
        </p>
      )}
    </>
  )
}

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="bg-ink-tint mt-2 h-2 overflow-hidden rounded-full"
    >
      <div className="bg-ledger h-full rounded-full" style={{ width: `${pct}%` }} />
    </div>
  )
}

function AccountCard({ account: a }: { account: PortalAccount }) {
  const Icon = a.type === 'target' ? Target : PiggyBank
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="bg-ledger-tint text-ledger flex size-10 shrink-0 items-center justify-center rounded-full">
            <Icon className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-semibold">
              {TYPE[a.type]}
              {a.productName ? ` · ${a.productName}` : ''}
            </p>
            <p className="text-ink-3 font-mono text-xs">{a.accountNumber}</p>
          </div>
        </div>
        {a.status !== 'active' && (
          <span className="bg-ochre-tint text-ochre rounded-sm px-2 py-0.5 text-xs font-medium capitalize">
            {a.status}
          </span>
        )}
      </div>
      <p className="text-ink-3 mt-4 text-xs">Balance</p>
      <p className="tabular text-2xl font-semibold">{money(a.balance)}</p>
      {a.thrift?.season && <SeasonProgress season={a.thrift.season} />}
      {a.thrift && !a.thrift.season && (
        <div className="mt-3 text-sm">
          <p className="text-ink-2">
            {a.thrift.paid} of {a.thrift.length} {a.thrift.frequency} contributions of{' '}
            {money(a.thrift.contribution)} this cycle
          </p>
          <Progress value={a.thrift.paid} max={a.thrift.length} label="Thrift cycle" />
        </div>
      )}
      {a.season && <SeasonProgress season={a.season} target />}
      {a.target && !a.season && (
        <div className="mt-3 text-sm">
          <p className="text-ink-2">
            Saving for {a.target.goalName}: {money(a.target.targetAmount)} by{' '}
            {formatDate(a.target.targetDate)}
          </p>
          <Progress
            value={parseDecimal(a.balance)}
            max={parseDecimal(a.target.targetAmount)}
            label={`Progress towards ${a.target.goalName}`}
          />
        </div>
      )}
    </Card>
  )
}

const ROW_STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: 'Paid', className: 'text-ledger' },
  part_paid: { label: 'Part paid', className: 'text-ochre' },
  overdue: { label: 'Overdue', className: 'text-brick' },
  due_today: { label: 'Due today', className: 'text-ochre' },
  upcoming: { label: 'Upcoming', className: 'text-ink-3' },
}

function LoanCard({ loan: l }: { loan: PortalLoan }) {
  const [open, setOpen] = useState(false)
  const paid = parseDecimal(l.amountPaid)
  const total = kobo(parseDecimal(l.totalRepayable) + parseDecimal(l.penaltiesCharged))
  const late = parseDecimal(l.arrears) > 0
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="bg-ledger-tint text-ledger flex size-10 shrink-0 items-center justify-center rounded-full">
            <HandCoins className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="font-semibold">Loan · {l.productName}</p>
            <p className="text-ink-3 font-mono text-xs">{l.loanNumber}</p>
          </div>
        </div>
        <span
          className={cn(
            'rounded-sm px-2 py-0.5 text-xs font-medium',
            l.status === 'closed'
              ? 'bg-ink-tint text-ink-2'
              : late
                ? 'bg-brick-tint text-brick-strong'
                : 'bg-ledger-tint text-ledger',
          )}
        >
          {l.status === 'closed'
            ? 'Fully paid'
            : l.status === 'approved'
              ? 'Approved'
              : late
                ? 'Behind'
                : 'Up to date'}
        </span>
      </div>
      {l.status === 'approved' ? (
        <p className="text-ink-2 mt-4 text-sm">
          Your loan of {money(l.principal)} is approved and waiting to be paid out.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="text-ink-3 text-xs">Still to pay</p>
              <p className="tabular text-2xl font-semibold">{money(l.outstanding)}</p>
            </div>
            {l.status === 'active' && l.nextDueDate && (
              <div>
                <p className="text-ink-3 text-xs">Next payment</p>
                <p className="tabular font-semibold">{money(l.nextDueAmount)}</p>
                <p className="text-ink-2 text-xs">{formatDate(l.nextDueDate)}</p>
              </div>
            )}
          </div>
          <p className="text-ink-2 mt-3 text-sm">
            Paid {money(l.amountPaid)} of {formatNaira(total)}
          </p>
          <Progress value={paid} max={total} label="Loan repaid" />
          {late && (
            <Alert tone="warning" className="mt-4">
              {money(l.arrears)} is overdue ({l.daysInArrears}{' '}
              {l.daysInArrears === 1 ? 'day' : 'days'}). Please pay your officer or the office as
              soon as you can.
            </Alert>
          )}
          {l.schedule.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="text-ink flex items-center gap-1 text-sm font-medium"
                aria-expanded={open}
              >
                {open ? 'Hide' : 'See'} repayment schedule
                <ChevronDown
                  className={cn('size-4 transition-transform', open && 'rotate-180')}
                  aria-hidden
                />
              </button>
              {open && (
                <ol className="divide-rule border-rule mt-3 divide-y border-y text-sm">
                  {l.schedule.map((r) => (
                    <li key={r.number} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-ink-2">
                        {r.number}. {formatDate(r.dueDate)}
                      </span>
                      <span className="tabular">{money(r.amount)}</span>
                      <span
                        className={cn(
                          'w-20 text-right text-xs font-medium',
                          ROW_STATUS[r.status]?.className,
                        )}
                      >
                        {ROW_STATUS[r.status]?.label}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function Transactions({
  token,
  session,
  summary,
}: {
  token: string
  session: string
  summary: PortalSummary
}) {
  const [account, setAccount] = useState<string | null>(null)
  const choices = summary.accounts.map((a) => ({ id: a.id as string | null, label: TYPE[a.type] }))
  const list = useInfiniteQuery({
    queryKey: ['portal', token, 'transactions', session, account],
    queryFn: ({ pageParam }) => portalApi.transactions(token, session, pageParam, account),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
  })
  const rows = list.data?.pages.flatMap((p) => p.results) ?? []
  return (
    <Card className="p-0">
      <div className="px-5 pt-5">
        <h2 className="font-semibold">Transactions</h2>
        {choices.length > 1 && (
          <div
            className="mt-3 flex flex-wrap gap-2"
            role="group"
            aria-label="Show transactions for"
          >
            {[{ id: null as string | null, label: 'All' }, ...choices].map((c) => (
              <button
                key={c.id ?? 'all'}
                type="button"
                onClick={() => setAccount(c.id)}
                aria-pressed={account === c.id}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm',
                  account === c.id
                    ? 'border-ledger bg-ledger text-white'
                    : 'border-rule-strong text-ink-2',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {list.isPending ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-ink-2 px-5 py-6 text-sm">No transactions yet.</p>
      ) : (
        <ul className="divide-rule mt-3 divide-y">
          {rows.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-5 py-3">
              <div
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full',
                  t.direction === 'credit'
                    ? 'bg-ledger-tint text-ledger'
                    : 'bg-ink-tint text-ink-2',
                )}
              >
                {t.direction === 'credit' ? (
                  <ArrowDownLeft className="size-4" aria-hidden />
                ) : (
                  <ArrowUpRight className="size-4" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {t.label}
                  {t.status === 'reversed' && (
                    <span className="text-ink-3 font-normal"> (reversed)</span>
                  )}
                </p>
                <p className="text-ink-3 text-xs">
                  {formatDate(t.createdAt)} · {t.accountNumber}
                </p>
              </div>
              <span
                className={cn(
                  'tabular text-sm font-semibold',
                  t.direction === 'credit' ? 'text-ledger' : 'text-ink',
                )}
              >
                {t.direction === 'credit' ? '+' : '−'}
                {money(t.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <div className="border-rule border-t p-3 text-center">
          <Button
            size="sm"
            variant="ghost"
            loading={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Show more
          </Button>
        </div>
      )}
    </Card>
  )
}

/** A seasonal member's progress towards the collection date, in plain words. */
function SeasonProgress({ season: s, target = false }: { season: PortalSeason; target?: boolean }) {
  const what = s.payout === 'package' ? 'your package' : 'your money'
  const period = target ? '' : ' this season'
  const message =
    s.status === 'collected'
      ? `You have collected ${what}${period}. Thank you!`
      : s.status === 'paid_up'
        ? s.collectionOpen
          ? `You have paid in full. Come and collect ${what}.`
          : `You have paid in full. Collect ${what} from ${formatDate(s.collectionDate)}.`
        : s.status === 'behind'
          ? `You are ${money(s.behind)} behind. Pay it to stay on track for ${formatDate(s.collectionDate)}.`
          : `You are on track. Collect ${what} from ${formatDate(s.collectionDate)}.`
  return (
    <div className="mt-3 text-sm">
      <p className="text-ink-2">
        {target ? 'Saved' : 'Paid'} {money(s.amountPaid)} of {money(s.target)}
        {period}
      </p>
      <Progress
        value={Number(s.amountPaid)}
        max={Number(s.target)}
        label={target ? 'Saved so far' : 'Paid this season'}
      />
      <p className={s.status === 'behind' ? 'text-brick mt-2 font-medium' : 'mt-2'}>{message}</p>
      {s.payout === 'package' && s.packageItems.length > 0 && s.status !== 'collected' && (
        <div className="mt-2">
          <p className="text-ink-2 text-xs">Your package</p>
          <ul className="mt-1 list-disc pl-5">
            {s.packageItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
