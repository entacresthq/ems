import { beforeEach, describe, expect, it } from 'vitest'
import { accountsApi } from '@/api/accounts'
import { isApiError, tokenStore } from '@/api/client'
import { thriftPlansApi } from '@/api/thriftPlans'
import { transactionsApi } from '@/api/transactions'
import { addDays, addMonths } from '@/lib/loans'
import { todayIso } from '@/lib/dates'
import { naira } from '@/lib/money'
import { seasonLength } from '@/lib/thrift'
import type { ThriftPlanInput } from '@/types'
import { db, resetMockDb } from '../db'
import { issueAccess } from '../utils'

const as = (email: string) => {
  const staff = db().staff.find((s) => s.email === email)!
  tokenStore.set(issueAccess(staff.id))
  return staff
}

async function apiError(promise: Promise<unknown>) {
  try {
    await promise
  } catch (e) {
    if (isApiError(e)) return e
  }
  throw new Error('Expected the request to fail')
}

const ITEMS = ['50kg bag of rice', '25L vegetable oil']

function seasonPlan(extra: Partial<ThriftPlanInput> = {}): ThriftPlanInput {
  const today = todayIso()
  return {
    name: 'Food Savings Basic',
    kind: 'seasonal',
    frequency: 'monthly',
    contributionAmount: naira(5_000),
    cycleLength: 0,
    seasonStart: addMonths(today, -2),
    collectionDate: addDays(addMonths(today, 1), 1),
    payout: 'package',
    packageItems: ITEMS,
    commission: { type: 'first_contribution' },
    allowedMisses: 0,
    earlyWithdrawalAllowed: false,
    status: 'active',
    ...extra,
  }
}

const contribute = (accountId: string, amount: number) =>
  transactionsApi.post({
    accountId,
    type: 'thrift_contribution',
    amount: naira(amount),
    paymentMethod: 'transfer',
    narration: '',
  })

describe('seasonal thrift plans', { timeout: 60_000 }, () => {
  beforeEach(async () => {
    await resetMockDb()
  }, 60_000)

  it('works out the season and refuses bad plans', async () => {
    as('md@ems.ng')
    const plan = await thriftPlansApi.create(seasonPlan())
    expect(plan.kind).toBe('seasonal')
    expect(plan.cycleLength).toBe(seasonLength(plan))
    expect(plan.packageItems).toEqual(ITEMS)

    const bad = await apiError(
      thriftPlansApi.create(
        seasonPlan({
          name: 'Bad',
          frequency: 'daily',
          packageItems: [],
          collectionDate: addDays(todayIso(), -1),
        }),
      ),
    )
    expect(Object.keys(bad.fieldErrors).sort()).toEqual([
      'collectionDate',
      'frequency',
      'packageItems',
    ])
  })

  it('tracks a member, lists them, and hands over the package', async () => {
    as('md@ems.ng')
    const plan = await thriftPlansApi.create(seasonPlan())
    const customer = db().customers.find((c) => c.status === 'active')!
    const account = await accountsApi.open({
      customerId: customer.id,
      type: 'thrift',
      thriftPlanId: plan.id,
    })
    const target = 5_000 * plan.cycleLength
    await contribute(account.id, target - 5_000)

    const before = (await accountsApi.get(account.id)).season!
    expect(before.amountPaid).toBe(naira(target - 5_000))
    expect(before.target).toBe(naira(target))
    expect(before.status).not.toBe('paid_up')
    expect((await thriftPlansApi.members(plan.id)).totals.members).toBe(1)

    // Not before the collection date.
    expect((await apiError(accountsApi.collectPackage(account.id))).message).toMatch(
      /Packages are collected from/,
    )
    const early = await apiError(
      transactionsApi.post({
        accountId: account.id,
        type: 'withdrawal',
        amount: naira(1_000),
        paymentMethod: 'cash',
        narration: '',
      }),
    )
    expect(early.message).toMatch(/collected from/)

    // Collection day arrives.
    db().thriftPlans.find((p) => p.id === plan.id)!.collectionDate = todayIso()
    expect((await apiError(accountsApi.collectPackage(account.id))).message).toMatch(
      /Collect the remaining ₦5,000.00 first/,
    )
    await contribute(account.id, 5_000)
    const done = await accountsApi.collectPackage(account.id)
    expect(done.balance).toBe(0)
    expect(done.season?.status).toBe('collected')
    const payout = db().transactions.find(
      (t) => t.accountId === account.id && t.type === 'thrift_payout',
    )!
    expect(payout.paymentMethod).toBeNull()
    expect((await apiError(accountsApi.collectPackage(account.id))).message).toMatch(
      /already collected/,
    )
    const summary = await thriftPlansApi.members(plan.id)
    expect(summary.totals.collected).toBe(1)
  })

  it('accepts monthly rotating plans', async () => {
    as('md@ems.ng')
    const plan = await thriftPlansApi.create({
      ...seasonPlan({ name: 'Monthly ₦10,000' }),
      kind: 'rotating',
      cycleLength: 12,
      seasonStart: null,
      collectionDate: null,
      payout: 'cash',
      packageItems: [],
    })
    expect([plan.frequency, plan.cycleLength, plan.packageItems]).toEqual(['monthly', 12, []])
  })
})
