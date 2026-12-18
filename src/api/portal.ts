import type { Id, Paginated } from '@/types'
import { api } from './client'

/**
 * A customer's private link (ems.entacrest.com/c/<token>), and what it shows them.
 * Money stays as decimal strings here; the page formats it.
 */

export interface PortalBusiness {
  name: string
  phone: string
}

export interface PortalAccount {
  id: Id
  accountNumber: string
  type: 'savings' | 'target' | 'thrift'
  productName: string | null
  status: string
  balance: string
  openedAt: string
  lastTransactionAt: string | null
  target: {
    goalName: string
    targetAmount: string
    targetDate: string
    lockUntilReached: boolean
  } | null
  thrift: {
    contribution: string
    frequency: string
    paid: number
    length: number
    /** Seasonal plans only (missing from older servers). */
    season?: PortalSeason | null
  } | null
  /** Target savings on a plan (missing from older servers). */
  season?: PortalSeason | null
}

/** A seasonal plan: everyone saves towards one collection date. Money as decimal strings. */
export interface PortalSeason {
  amountPaid: string
  target: string
  expected: string
  behind: string
  status: 'on_track' | 'behind' | 'paid_up' | 'collected'
  collectionDate: string
  collectionOpen: boolean
  payout: 'cash' | 'package'
  packageItems: string[]
}

export interface PortalScheduleRow {
  number: number
  dueDate: string
  amount: string
  paid: string
  status: 'paid' | 'part_paid' | 'overdue' | 'due_today' | 'upcoming'
}

export interface PortalLoan {
  id: Id
  loanNumber: string
  accountNumber: string | null
  productName: string
  status: string
  kind: 'cash' | 'bnpl'
  principal: string
  totalRepayable: string
  amountPaid: string
  outstanding: string
  arrears: string
  daysInArrears: number
  penaltiesCharged: string
  frequency: string
  installmentAmount: string
  installmentCount: number
  nextDueDate: string | null
  nextDueAmount: string | null
  maturityDate: string | null
  schedule: PortalScheduleRow[]
}

export interface PortalSummary {
  business: PortalBusiness
  customer: { firstName: string; lastName: string; customerNumber: string }
  accounts: PortalAccount[]
  loans: PortalLoan[]
}

export interface PortalTransaction {
  id: Id
  reference: string
  type: string
  label: string
  direction: 'credit' | 'debit'
  amount: string
  balanceAfter: string
  accountNumber: string
  status: string
  createdAt: string
}

const headers = (session: string) => ({ 'X-Portal-Session': session })

export const portalApi = {
  open: (token: string) =>
    api.get<{ business: PortalBusiness; firstName: string }>(`/portal/${token}/`, { auth: false }),
  unlock: (token: string, phoneLast4: string) =>
    api.post<{ session: string; expiresIn: number }>(
      `/portal/${token}/unlock/`,
      { phoneLast4 },
      { auth: false },
    ),
  summary: (token: string, session: string) =>
    api.get<PortalSummary>(`/portal/${token}/summary/`, { auth: false, headers: headers(session) }),
  transactions: (token: string, session: string, page: number, account: Id | null) =>
    api.get<Paginated<PortalTransaction>>(`/portal/${token}/transactions/`, {
      auth: false,
      headers: headers(session),
      query: { page, pageSize: 20, account: account ?? undefined },
    }),
}

/** Staff: a customer's link, sending it, and replacing it. */
export const customerLinkApi = {
  get: (customerId: Id) => api.get<{ url: string }>(`/customers/${customerId}/portal-link/`),
  send: (customerId: Id) =>
    api.post<{ url: string; smsStatus: 'sent' | 'queued' | 'failed' }>(
      `/customers/${customerId}/portal-link/send/`,
    ),
  reset: (customerId: Id) =>
    api.post<{ url: string }>(`/customers/${customerId}/portal-link/reset/`),
}
