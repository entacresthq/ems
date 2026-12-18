import type { Kobo } from '@/lib/money'
import type { Id, IsoDate } from './common'

export type ThriftFrequency = 'daily' | 'weekly' | 'monthly'

/**
 * Rotating: each member's cycle starts when they join, and repeats ("ajo"). Seasonal: everyone
 * saves towards one shared collection date, e.g. food savings collected in December.
 */
export type ThriftKind = 'rotating' | 'seasonal'
/** What a member who completes receives: the money, or a package of goods. */
export type ThriftPayout = 'cash' | 'package'

export type CommissionRule =
  /** Collector keeps one contribution per cycle (common "ajo" practice). */
  | { type: 'first_contribution' }
  | { type: 'percentage'; percent: string }
  | { type: 'flat'; amount: Kobo }

export interface ThriftPlan {
  id: Id
  /** Two digits used inside account numbers. */
  code: string
  name: string
  kind: ThriftKind
  frequency: ThriftFrequency
  contributionAmount: Kobo
  /** Number of contributions in one cycle (e.g. 31 days). Seasonal: worked out from the dates. */
  cycleLength: number
  /** Seasonal only: when contributions start, and when members collect. */
  seasonStart: IsoDate | null
  collectionDate: IsoDate | null
  payout: ThriftPayout
  /** What is in the package, one item each, e.g. "50kg bag of rice". */
  packageItems: string[]
  commission: CommissionRule
  /** Contributions a customer may miss before payout is delayed. */
  allowedMisses: number
  earlyWithdrawalAllowed: boolean
  status: 'active' | 'retired'
}

export type RepaymentFrequency = 'daily' | 'weekly' | 'monthly'
export type InterestMethod = 'flat' | 'reducing_balance'

/** Cash loan: money paid to the customer. BNPL: the company buys an item for the customer. */
export type LoanKind = 'cash' | 'bnpl'

/**
 * How the interest rate is read.
 * - monthly: the rate applies for every month the loan runs.
 * - overall: one rate for the whole loan, however long it runs (always flat).
 */
export type InterestBasis = 'monthly' | 'overall'

export type FeeRule =
  { type: 'none' } | { type: 'percentage'; percent: string } | { type: 'flat'; amount: Kobo }

export type PenaltyRule = {
  graceDays: number
  /** Penalty stops growing once it reaches this percent of the arrears. */
  capPercent: string
} & (
  | {
      type: 'percentage'
      /** Percent of the overdue amount charged per day late. */
      percentPerDay: string
    }
  | {
      type: 'flat'
      /** A fixed amount charged for every day late. */
      amountPerDay: Kobo
    }
)

export interface LoanProduct {
  id: Id
  code: string
  name: string
  kind: LoanKind
  interestMethod: InterestMethod
  interestBasis: InterestBasis
  /** Interest rate as a decimal string, e.g. "4.00". Read according to interestBasis. */
  ratePercent: string
  repaymentFrequency: RepaymentFrequency
  minTenor: number
  maxTenor: number
  /** Loan amount for cash loans; item price for BNPL. */
  minAmount: Kobo
  maxAmount: Kobo
  processingFee: FeeRule
  penalty: PenaltyRule
  requiresGuarantor: boolean
  status: 'active' | 'retired'
}

/** The code is assigned by the server. */
export type ThriftPlanInput = Omit<ThriftPlan, 'id' | 'code'>

/**
 * A target savings plan: members pay a fixed amount every week or month from the start date,
 * towards a target reached by the target date (food savings collected in December, school fees
 * in September). They get the money, or a package of goods, from the target date.
 */
export interface TargetPlan {
  id: Id
  name: string
  frequency: 'weekly' | 'monthly'
  contributionAmount: Kobo
  startDate: IsoDate
  targetDate: IsoDate
  /** Payments from the start date before the target date (worked out by the server). */
  contributions: number
  /** Contribution × contributions. */
  targetAmount: Kobo
  payout: ThriftPayout
  packageItems: string[]
  earlyWithdrawalAllowed: boolean
  status: 'active' | 'retired'
}

export type TargetPlanInput = Omit<TargetPlan, 'id' | 'contributions' | 'targetAmount'>

export type SeasonStatus = 'on_track' | 'behind' | 'paid_up' | 'collected'

/** Where a member of a seasonal plan stands. Progress is counted by amount paid. */
export interface SeasonProgress {
  amountPaid: Kobo
  /** Contribution × the season's contributions. */
  target: Kobo
  /** What should have been paid by today. */
  expected: Kobo
  behind: Kobo
  status: SeasonStatus
  collectionDate: IsoDate
  collectionOpen: boolean
  payout: ThriftPayout
  packageItems: string[]
}

export interface SeasonMember {
  accountId: Id
  accountNumber: string
  customerId: Id
  customerName: string
  phone: string
  balance: Kobo
  status: string
  season: SeasonProgress | null
}

/** Everyone on a seasonal thrift plan or a target savings plan, and where each stands. */
export interface SeasonSummary<P = ThriftPlan> {
  plan: P
  target: Kobo
  members: SeasonMember[]
  totals: {
    onTrack: number
    behind: number
    paidUp: number
    collected: number
    members: number
    saved: Kobo
    /** Members likely to collect: collected, paid up or on track. */
    packages: number
  }
}
