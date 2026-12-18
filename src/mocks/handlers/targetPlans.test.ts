import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountsApi } from '@/api/accounts'
import { isApiError, tokenStore } from '@/api/client'
import { targetPlansApi } from '@/api/targetPlans'
import { transactionsApi } from '@/api/transactions'
import { todayIso } from '@/lib/dates'
import { addDays, addMonths } from '@/lib/loans'
import { naira } from '@/lib/money'
import type { TargetPlanInput } from '@/types'
import { db, resetMockDb } from '../db'
import { issueAccess } from '../utils'

// Target savings plans: members pay towards a target by a date, for cash or a package.

async function apiError(promise: Promise<unknown>) {
  try {
    await promise
  } catch (e) {
    if (isApiError(e)) return e
  }
  throw new Error('Expected the request to fail')
}

const food = (extra: Partial<TargetPlanInput> = {}): TargetPlanInput => ({
  name: 'Food Savings Family',
  frequency: 'monthly',
  contributionAmount: naira(10_000),
  startDate: addMonths(todayIso(), -2),
  targetDate: addDays(addMonths(todayIso(), 1), 1),
  payout: 'package',
  packageItems: ['50kg bag of rice', '25L vegetable oil'],
  earlyWithdrawalAllowed: false,
  status: 'active',
  ...extra,
})

describe('target savings plans', () => {
  let customerId: string
  let mdId: string

  beforeEach(() => {
    resetMockDb()
    const md = db().staff.find((s) => s.role === 'md')!
    mdId = md.id
    tokenStore.set(issueAccess(md.id))
    customerId = db().customers.find((c) => c.status === 'active')!.id
  })

  it('works out the payments and the target', async () => {
    const plan = await targetPlansApi.create(food())
    expect(plan.contributions).toBe(4)
    expect(plan.targetAmount).toBe(naira(40_000))
    const listed = await targetPlansApi.list()
    expect(listed.results.map((p) => p.name)).toEqual(['Food Savings Family'])
    const e = await apiError(targetPlansApi.create(food({ packageItems: [] })))
    expect(Object.keys(e.fieldErrors)).toEqual(['name', 'packageItems'])
  })

  it('opens a member on a plan, tracks them and keeps the money locked for the package', async () => {
    const plan = await targetPlansApi.create(food())
    const account = await accountsApi.open({
      customerId,
      type: 'target',
      thriftPlanId: null,
      targetPlanId: plan.id,
    })
    expect(account.productId).toBe(plan.id)
    expect(account.target?.lockUntilDate).toBe(true)

    await transactionsApi.post({
      accountId: account.id,
      type: 'deposit',
      amount: naira(40_000),
      paymentMethod: 'transfer',
      narration: '',
    })
    const detail = await accountsApi.get(account.id)
    expect(detail.season?.status).toBe('paid_up')
    expect(detail.season?.target).toBe(naira(40_000))

    const locked = await apiError(
      transactionsApi.post({
        accountId: account.id,
        type: 'withdrawal',
        amount: naira(1_000),
        paymentMethod: 'cash',
        narration: '',
      }),
    )
    expect(locked.message).toMatch(/locked until/)
    const early = await apiError(accountsApi.collectPackage(account.id))
    expect(early.message).toMatch(/Packages are collected from/)

    const summary = await targetPlansApi.members(plan.id)
    expect(summary.totals.paidUp).toBe(1)
    expect(summary.plan.name).toBe('Food Savings Family')
  })

  it('records the package collected as goods on the target date', async () => {
    const plan = await targetPlansApi.create(food())
    const account = await accountsApi.open({
      customerId,
      type: 'target',
      thriftPlanId: null,
      targetPlanId: plan.id,
    })
    await transactionsApi.post({
      accountId: account.id,
      type: 'deposit',
      amount: naira(40_000),
      paymentMethod: 'cash',
      narration: '',
    })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${plan.targetDate}T12:00:00+01:00`))
    tokenStore.set(issueAccess(mdId)) // the old token expired as the clock moved on
    try {
      const done = await accountsApi.collectPackage(account.id)
      expect(done.balance).toBe(0)
      expect(done.season?.status).toBe('collected')
      const goods = db().transactions.find((t) => t.accountId === account.id && t.amount > 0)!
      expect(goods.narration).toBe('Collected the Food Savings Family package')
      expect(goods.paymentMethod).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps members in step when the plan changes', async () => {
    const plan = await targetPlansApi.create(food())
    const account = await accountsApi.open({
      customerId,
      type: 'target',
      thriftPlanId: null,
      targetPlanId: plan.id,
    })
    await targetPlansApi.update(plan.id, {
      name: 'Food Savings 2027',
      contributionAmount: naira(15_000),
    })
    const after = await accountsApi.get(account.id)
    expect(after.productName).toBe('Food Savings 2027')
    expect(after.target?.targetAmount).toBe(naira(60_000))
  })
})
