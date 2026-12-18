import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Users } from 'lucide-react'
import { isApiError } from '@/api/client'
import { thriftPlanKeys, thriftPlansApi } from '@/api/thriftPlans'
import { DataTable, type Column } from '@/components/data/DataTable'
import { MoneyInput } from '@/components/form/MoneyInput'
import { Checkbox, Select, TextArea, TextInput } from '@/components/form/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Money } from '@/components/ui/display'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { useCurrentUser } from '@/features/auth/AuthProvider'
import { formatDate, todayIso } from '@/lib/dates'
import { formatNaira, kobo, naira, type Kobo } from '@/lib/money'
import { hasPermission } from '@/lib/permissions'
import { seasonLength } from '@/lib/thrift'
import type { CommissionRule, ThriftPlan, ThriftPlanInput } from '@/types'
import { PlanMembersDialog } from './PlanMembersDialog'

const FREQUENCY_LABELS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' } as const
const PERIOD_WORDS = { daily: 'days', weekly: 'weeks', monthly: 'months' } as const

export function describeCommission(c: CommissionRule): string {
  if (c.type === 'first_contribution') return 'First contribution of each cycle'
  if (c.type === 'percentage') return `${c.percent}% of each contribution`
  return `${formatNaira(c.amount)} per cycle`
}

/** What a saver gets back from one full cycle, after the fee. */
export function cyclePayout(
  p: Pick<ThriftPlan, 'contributionAmount' | 'cycleLength' | 'commission'>,
): Kobo {
  const gross = p.contributionAmount * p.cycleLength
  const fee =
    p.commission.type === 'first_contribution'
      ? p.contributionAmount
      : p.commission.type === 'percentage'
        ? Math.round((gross * Number(p.commission.percent)) / 100)
        : p.commission.amount
  return kobo(Math.max(0, gross - fee))
}

export function ThriftPlansPage() {
  const user = useCurrentUser()
  const canManage = hasPermission(user, 'thrift_plans.manage')
  const [editing, setEditing] = useState<ThriftPlan | 'new' | null>(null)
  const [season, setSeason] = useState<ThriftPlan | null>(null)
  const query = useQuery({ queryKey: thriftPlanKeys.list(), queryFn: () => thriftPlansApi.list() })

  const columns: Column<ThriftPlan>[] = [
    { id: 'name', header: 'Plan', cell: (p) => <span className="font-medium">{p.name}</span> },
    { id: 'code', header: 'Code', cell: (p) => <span className="font-mono">{p.code}</span> },
    {
      id: 'kind',
      header: 'Type',
      cell: (p) =>
        p.kind === 'seasonal' ? (
          <span>
            Seasonal
            <span className="text-ink-2 block text-xs">
              Collect {formatDate(p.collectionDate!)}
            </span>
          </span>
        ) : (
          'Rotating'
        ),
    },
    { id: 'freq', header: 'Frequency', cell: (p) => FREQUENCY_LABELS[p.frequency] },
    {
      id: 'amount',
      header: 'Contribution',
      align: 'right',
      cell: (p) => <Money value={p.contributionAmount} />,
    },
    {
      id: 'cycle',
      header: 'Cycle',
      align: 'right',
      cell: (p) => `${p.cycleLength} ${PERIOD_WORDS[p.frequency]}`,
    },
    { id: 'fee', header: 'Collection fee', cell: (p) => describeCommission(p.commission) },
    {
      id: 'payout',
      header: 'Payout per cycle',
      align: 'right',
      cell: (p) =>
        p.payout === 'package' ? (
          <span title={p.packageItems.join(', ')}>Package</span>
        ) : (
          <Money value={cyclePayout(p)} />
        ),
    },
    { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    {
      id: 'members',
      header: <span className="sr-only">Members</span>,
      cell: (p) =>
        p.kind === 'seasonal' && (
          <Button
            size="sm"
            icon={<Users className="size-4" aria-hidden />}
            onClick={(e) => {
              e.stopPropagation()
              setSeason(p)
            }}
          >
            Members
          </Button>
        ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Thrift plans"
        description="The savings plans officers collect for. Retired plans stay on existing accounts but can't be chosen for new ones."
        actions={
          canManage && (
            <Button
              variant="primary"
              icon={<Plus className="size-4" aria-hidden />}
              onClick={() => setEditing('new')}
              data-tour="thrift-new"
            >
              New plan
            </Button>
          )
        }
      />
      <DataTable
        caption="Thrift plans"
        columns={columns}
        rows={query.data?.results}
        getRowId={(p) => p.id}
        isLoading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
        onRowClick={canManage ? setEditing : undefined}
        density="comfortable"
        empty={{
          title: 'No thrift plans yet',
          description: canManage
            ? 'Create the first plan with “New plan”.'
            : 'An administrator needs to create thrift plans.',
        }}
      />
      {editing && (
        <PlanDialog plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
      {season && <SeasonDialog plan={season} onClose={() => setSeason(null)} />}
    </>
  )
}

function PlanDialog({ plan, onClose }: { plan: ThriftPlan | null; onClose: () => void }) {
  const [name, setName] = useState(plan?.name ?? '')
  const [kind, setKind] = useState<ThriftPlan['kind']>(plan?.kind ?? 'rotating')
  const [frequency, setFrequency] = useState<ThriftPlan['frequency']>(plan?.frequency ?? 'daily')
  const [seasonStart, setSeasonStart] = useState(plan?.seasonStart ?? '')
  const [collectionDate, setCollectionDate] = useState(plan?.collectionDate ?? '')
  const [payout, setPayout] = useState<ThriftPlan['payout']>(plan?.payout ?? 'package')
  const [items, setItems] = useState((plan?.packageItems ?? []).join('\n'))
  const [amount, setAmount] = useState<Kobo | null>(plan?.contributionAmount ?? null)
  const [cycle, setCycle] = useState(String(plan?.cycleLength ?? 31))
  const [commissionType, setCommissionType] = useState<CommissionRule['type']>(
    plan?.commission.type ?? 'first_contribution',
  )
  const [percent, setPercent] = useState(
    plan?.commission.type === 'percentage' ? plan.commission.percent : '3.00',
  )
  const [flat, setFlat] = useState<Kobo | null>(
    plan?.commission.type === 'flat' ? plan.commission.amount : naira(500),
  )
  const [misses, setMisses] = useState(String(plan?.allowedMisses ?? 3))
  const [early, setEarly] = useState(plan?.earlyWithdrawalAllowed ?? false)
  const [status, setStatus] = useState<ThriftPlan['status']>(plan?.status ?? 'active')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const queryClient = useQueryClient()
  const toast = useToast()

  const seasonal = kind === 'seasonal'
  const contributions = seasonal
    ? seasonLength({
        frequency,
        seasonStart: seasonStart || null,
        collectionDate: collectionDate || null,
      })
    : Number(cycle) || 0
  const chooseKind = (next: ThriftPlan['kind']) => {
    setKind(next)
    if (next === 'seasonal' && frequency === 'daily') setFrequency('monthly')
  }

  const commission: CommissionRule =
    commissionType === 'percentage'
      ? { type: 'percentage', percent }
      : commissionType === 'flat'
        ? { type: 'flat', amount: flat ?? kobo(0) }
        : { type: 'first_contribution' }

  const submit = async () => {
    if (!amount) {
      setErrors({ contributionAmount: 'Enter the contribution amount.' })
      return
    }
    const input: ThriftPlanInput = {
      name: name.trim(),
      kind,
      frequency,
      contributionAmount: amount,
      cycleLength: seasonal ? contributions : Number(cycle),
      seasonStart: seasonal ? seasonStart || null : null,
      collectionDate: seasonal ? collectionDate || null : null,
      payout: seasonal ? payout : 'cash',
      packageItems:
        seasonal && payout === 'package'
          ? items
              .split('\n')
              .map((i) => i.trim())
              .filter(Boolean)
          : [],
      commission,
      allowedMisses: Number(misses),
      earlyWithdrawalAllowed: early,
      status,
    }
    setBusy(true)
    setErrors({})
    setFormError(null)
    try {
      const saved = plan
        ? await thriftPlansApi.update(plan.id, input)
        : await thriftPlansApi.create(input)
      await queryClient.invalidateQueries({ queryKey: thriftPlanKeys.all })
      toast({ title: plan ? 'Plan updated' : 'Plan created', description: saved.name })
      onClose()
    } catch (e) {
      if (isApiError(e)) {
        setErrors(
          Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, v.join(' ')])),
        )
        setFormError(e.formErrors.join(' ') || null)
      } else setFormError('The plan was not saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const preview = amount
    ? cyclePayout({ contributionAmount: amount, cycleLength: contributions, commission })
    : null

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={plan ? `Edit ${plan.name}` : 'New thrift plan'}
      description={
        plan ? 'Changes apply to future collections on every account in this plan.' : undefined
      }
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            {plan ? 'Save plan' : 'Create plan'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {formError && (
          <Alert tone="danger" className="sm:col-span-2">
            {formError}
          </Alert>
        )}
        <TextInput
          label="Plan name"
          containerClassName="sm:col-span-2"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          placeholder="e.g. Daily ₦1,000"
        />
        <Select
          label="Type of plan"
          containerClassName="sm:col-span-2"
          value={kind}
          onChange={(e) => chooseKind(e.target.value as ThriftPlan['kind'])}
          error={errors.kind}
          hint={
            seasonal
              ? 'Everyone saves towards one collection date, e.g. food savings collected in December.'
              : 'Each member’s cycle starts when they join, and repeats (ajo/esusu).'
          }
        >
          <option value="rotating">Rotating: each member’s own cycle</option>
          <option value="seasonal">Seasonal: one collection date for everyone</option>
        </Select>
        <Select
          label="Frequency"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as ThriftPlan['frequency'])}
          error={errors.frequency}
        >
          {!seasonal && <option value="daily">Daily (working days)</option>}
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </Select>
        <MoneyInput
          label="Contribution"
          value={amount}
          onChange={setAmount}
          error={errors.contributionAmount}
        />
        {seasonal ? (
          <>
            <TextInput
              label="Season starts"
              type="date"
              value={seasonStart}
              onChange={(e) => setSeasonStart(e.target.value)}
              hint="The first contribution is due on this date."
              error={errors.seasonStart}
            />
            <TextInput
              label="Collection date"
              type="date"
              min={todayIso()}
              value={collectionDate}
              onChange={(e) => setCollectionDate(e.target.value)}
              hint="Members collect from this date."
              error={errors.collectionDate}
            />
            <Select
              label="Members receive"
              containerClassName="sm:col-span-2"
              value={payout}
              onChange={(e) => setPayout(e.target.value as ThriftPlan['payout'])}
              error={errors.payout}
            >
              <option value="package">A package of goods (e.g. food items)</option>
              <option value="cash">Their money in cash or transfer</option>
            </Select>
            {payout === 'package' && (
              <TextArea
                label="What is in the package"
                containerClassName="sm:col-span-2"
                rows={5}
                value={items}
                onChange={(e) => setItems(e.target.value)}
                hint="One item per line, e.g. 50kg bag of rice. Members see this on their page."
                error={errors.packageItems}
              />
            )}
          </>
        ) : (
          <>
            <TextInput
              label="Cycle length"
              inputMode="numeric"
              value={cycle}
              onChange={(e) => setCycle(e.target.value.replace(/\D/g, ''))}
              hint={`Number of ${frequency} contributions, e.g. ${
                frequency === 'daily' ? 31 : frequency === 'weekly' ? 13 : 12
              }.`}
              error={errors.cycleLength}
            />
            <TextInput
              label="Missed contributions allowed"
              inputMode="numeric"
              value={misses}
              onChange={(e) => setMisses(e.target.value.replace(/\D/g, ''))}
              hint="Before the payout is held back."
              error={errors.allowedMisses}
            />
          </>
        )}
        <Select
          label="Collection fee"
          value={commissionType}
          onChange={(e) => setCommissionType(e.target.value as CommissionRule['type'])}
          error={errors['commission.type']}
        >
          <option value="first_contribution">First contribution of each cycle</option>
          <option value="percentage">Percentage of each contribution</option>
          <option value="flat">Flat fee per cycle</option>
        </Select>
        {commissionType === 'percentage' && (
          <TextInput
            label="Percentage"
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            error={errors['commission.percent']}
          />
        )}
        {commissionType === 'flat' && (
          <MoneyInput
            label="Flat fee"
            value={flat}
            onChange={setFlat}
            error={errors['commission.amount']}
          />
        )}
        {commissionType === 'first_contribution' && <div />}
        <Select
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as ThriftPlan['status'])}
          error={errors.status}
        >
          <option value="active">Active</option>
          <option value="retired">Retired</option>
        </Select>
        <div className="flex items-end">
          <Checkbox
            label="Allow early withdrawal"
            checked={early}
            onChange={(e) => setEarly(e.target.checked)}
          />
        </div>
        {seasonal && amount && contributions > 0 && (
          <p className="bg-paper rounded px-3 py-2 text-sm sm:col-span-2">
            {contributions} {frequency} contributions. Each member saves{' '}
            <strong className="tabular">{formatNaira(kobo(amount * contributions))}</strong> by{' '}
            {formatDate(collectionDate)}. Members who join late pay what they missed.
          </p>
        )}
        {!seasonal && preview !== null && (
          <p className="bg-paper rounded px-3 py-2 text-sm sm:col-span-2">
            A saver who pays every time gets{' '}
            <strong className="tabular">{formatNaira(preview)}</strong> at the end of the cycle.
          </p>
        )}
      </div>
    </Dialog>
  )
}

/** Everyone on a seasonal plan: who is paid up, who is behind, and how many packages to prepare. */
function SeasonDialog({ plan, onClose }: { plan: ThriftPlan; onClose: () => void }) {
  const query = useQuery({
    queryKey: thriftPlanKeys.members(plan.id),
    queryFn: () => thriftPlansApi.members(plan.id),
  })
  return (
    <PlanMembersDialog
      name={plan.name}
      collectionDate={plan.collectionDate!}
      target={kobo(plan.contributionAmount * plan.cycleLength)}
      payout={plan.payout}
      packageItems={plan.packageItems}
      data={query.data}
      error={query.error}
      emptyText="Nobody has joined yet. Open a thrift account on this plan for each member."
      onClose={onClose}
    />
  )
}
