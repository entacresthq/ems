import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Users } from 'lucide-react'
import { isApiError } from '@/api/client'
import { targetPlanKeys, targetPlansApi } from '@/api/targetPlans'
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
import { formatNaira, kobo, type Kobo } from '@/lib/money'
import { hasPermission } from '@/lib/permissions'
import { scheduleDates } from '@/lib/thrift'
import type { TargetPlan, TargetPlanInput } from '@/types'
import { PlanMembersDialog } from './PlanMembersDialog'

const FREQUENCY_LABELS = { weekly: 'Weekly', monthly: 'Monthly' } as const

/**
 * Target savings plans the business offers, e.g. food savings collected in December or school
 * fees in September. A customer can also save towards a custom goal of their own, set when the
 * account is opened.
 */
export function TargetPlansPage() {
  const user = useCurrentUser()
  // Target plans use the thrift plan permissions: both are savings plans the business offers.
  const canManage = hasPermission(user, 'thrift_plans.manage')
  const [editing, setEditing] = useState<TargetPlan | 'new' | null>(null)
  const [members, setMembers] = useState<TargetPlan | null>(null)
  const query = useQuery({ queryKey: targetPlanKeys.list(), queryFn: () => targetPlansApi.list() })

  const columns: Column<TargetPlan>[] = [
    { id: 'name', header: 'Plan', cell: (p) => <span className="font-medium">{p.name}</span> },
    {
      id: 'pay',
      header: 'Members pay',
      cell: (p) => (
        <span>
          <Money value={p.contributionAmount} /> {p.frequency === 'weekly' ? 'a week' : 'a month'}
          <span className="text-ink-2 block text-xs">
            {p.contributions} payments from {formatDate(p.startDate)}
          </span>
        </span>
      ),
    },
    {
      id: 'target',
      header: 'Target',
      align: 'right',
      cell: (p) => (
        <span>
          <Money value={p.targetAmount} />
          <span className="text-ink-2 block text-xs">by {formatDate(p.targetDate)}</span>
        </span>
      ),
    },
    {
      id: 'payout',
      header: 'Members receive',
      cell: (p) =>
        p.payout === 'package' ? (
          <span title={p.packageItems.join(', ')}>A package</span>
        ) : (
          'Their money'
        ),
    },
    { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
    {
      id: 'members',
      header: <span className="sr-only">Members</span>,
      cell: (p) => (
        <Button
          size="sm"
          icon={<Users className="size-4" aria-hidden />}
          onClick={(e) => {
            e.stopPropagation()
            setMembers(p)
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
        title="Target savings plans"
        description="Plans where members save towards a target by a date, like food savings collected in December. Customers can also save towards a custom goal of their own."
        actions={
          canManage && (
            <Button
              variant="primary"
              icon={<Plus className="size-4" aria-hidden />}
              onClick={() => setEditing('new')}
            >
              New plan
            </Button>
          )
        }
      />
      <DataTable
        caption="Target savings plans"
        columns={columns}
        rows={query.data?.results}
        getRowId={(p) => p.id}
        isLoading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
        onRowClick={canManage ? setEditing : undefined}
        density="comfortable"
        empty={{
          title: 'No target savings plans yet',
          description: canManage
            ? 'Create the first plan with “New plan”.'
            : 'An administrator needs to create target savings plans.',
        }}
      />
      {editing && (
        <TargetPlanDialog
          plan={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {members && <MembersDialog plan={members} onClose={() => setMembers(null)} />}
    </>
  )
}

function MembersDialog({ plan, onClose }: { plan: TargetPlan; onClose: () => void }) {
  const query = useQuery({
    queryKey: targetPlanKeys.members(plan.id),
    queryFn: () => targetPlansApi.members(plan.id),
  })
  return (
    <PlanMembersDialog
      name={plan.name}
      collectionDate={plan.targetDate}
      target={plan.targetAmount}
      payout={plan.payout}
      packageItems={plan.packageItems}
      data={query.data}
      error={query.error}
      emptyText="Nobody has joined yet. Open a target savings account on this plan for each member."
      onClose={onClose}
    />
  )
}

function TargetPlanDialog({ plan, onClose }: { plan: TargetPlan | null; onClose: () => void }) {
  const [name, setName] = useState(plan?.name ?? '')
  const [frequency, setFrequency] = useState<TargetPlan['frequency']>(plan?.frequency ?? 'monthly')
  const [amount, setAmount] = useState<Kobo | null>(plan?.contributionAmount ?? null)
  const [startDate, setStartDate] = useState(plan?.startDate ?? '')
  const [targetDate, setTargetDate] = useState(plan?.targetDate ?? '')
  const [payout, setPayout] = useState<TargetPlan['payout']>(plan?.payout ?? 'package')
  const [items, setItems] = useState((plan?.packageItems ?? []).join('\n'))
  const [early, setEarly] = useState(plan?.earlyWithdrawalAllowed ?? false)
  const [status, setStatus] = useState<TargetPlan['status']>(plan?.status ?? 'active')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const queryClient = useQueryClient()
  const toast = useToast()

  const payments = scheduleDates(startDate || null, targetDate || null, frequency).length

  const submit = async () => {
    if (!amount) {
      setErrors({ contributionAmount: 'Enter how much members pay each time.' })
      return
    }
    const input: TargetPlanInput = {
      name: name.trim(),
      frequency,
      contributionAmount: amount,
      startDate,
      targetDate,
      payout,
      packageItems:
        payout === 'package'
          ? items
              .split('\n')
              .map((i) => i.trim())
              .filter(Boolean)
          : [],
      earlyWithdrawalAllowed: early,
      status,
    }
    setBusy(true)
    setErrors({})
    setFormError(null)
    try {
      const saved = plan
        ? await targetPlansApi.update(plan.id, input)
        : await targetPlansApi.create(input)
      await queryClient.invalidateQueries({ queryKey: targetPlanKeys.all })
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

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={plan ? `Edit ${plan.name}` : 'New target savings plan'}
      description={
        plan
          ? 'Changes apply to every member of this plan: their target, date and package.'
          : 'Members pay a fixed amount every week or month towards a target by a date.'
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
          placeholder="e.g. Food Savings Family 2027"
          maxLength={60}
        />
        <Select
          label="Members pay"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as TargetPlan['frequency'])}
          error={errors.frequency}
        >
          {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <MoneyInput
          label="Amount each time"
          value={amount}
          onChange={setAmount}
          error={errors.contributionAmount}
        />
        <TextInput
          label="First payment"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          hint="The first payment is due on this date."
          error={errors.startDate}
        />
        <TextInput
          label="Target date"
          type="date"
          min={todayIso()}
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          hint="Members collect from this date."
          error={errors.targetDate}
        />
        <Select
          label="Members receive"
          containerClassName="sm:col-span-2"
          value={payout}
          onChange={(e) => setPayout(e.target.value as TargetPlan['payout'])}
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
        <Select
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as TargetPlan['status'])}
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
        {amount && payments > 0 && (
          <p className="bg-paper rounded px-3 py-2 text-sm sm:col-span-2">
            {payments} {frequency} payments. Each member saves{' '}
            <strong className="tabular">{formatNaira(kobo(amount * payments))}</strong> by{' '}
            {formatDate(targetDate)}. Members who join late pay what they missed.{' '}
            {early
              ? 'They can withdraw at any time.'
              : payout === 'package'
                ? 'Their savings stay locked until the target date.'
                : 'Their savings stay locked until they reach the target or the date passes.'}
          </p>
        )}
      </div>
    </Dialog>
  )
}
