import type { Kobo } from '@/lib/money'
import type { AccountType } from './accounts'
import type { Permission, Role } from './auth'
import type { Id, IsoDate, IsoDateTime, ListParams } from './common'

export const SMS_TEMPLATE_KEYS = [
  'collection_receipt',
  'loan_disbursed',
  'repayment_reminder',
  'arrears_reminder',
  'thrift_payout',
  'package_collected',
  'login_otp',
] as const
export type SmsTemplateKey = (typeof SMS_TEMPLATE_KEYS)[number]

export interface SmsTemplate {
  key: SmsTemplateKey
  label: string
  /** When it is sent. */
  trigger: string
  body: string
  /** Placeholders available in this template, e.g. {customer_name}. */
  placeholders: string[]
  enabled: boolean
}

export interface Holiday {
  date: IsoDate
  name: string
}

/**
 * How new account numbers are built, in this order:
 * prefix, branch code, product code, year, serial number.
 * Accounts that already exist keep the number they were given.
 */
export interface AccountNumberFormat {
  /** Up to four letters or digits, e.g. "EMS". Can be empty. */
  prefix: string
  /** Two-digit branch code. */
  includeBranch: boolean
  /** Two-digit product code (savings 10, target savings 11, or the plan or loan product code). */
  includeProduct: boolean
  /** Last two digits of the year the account is opened. */
  includeYear: boolean
  /** How many digits the running serial number has (3 to 10). */
  serialLength: number
  /** Placed between the parts. */
  separator: '' | '-'
}

/** What one withdrawal costs the customer. */
export type WithdrawalCharge =
  | { type: 'none' }
  | {
      type: 'percentage'
      /** Percent of the amount withdrawn, as a decimal string, e.g. "1.00". */
      percent: string
      /** Most charged on one withdrawal; null for no limit. */
      cap: Kobo | null
    }
  | { type: 'flat'; amount: Kobo }

/** Charges taken from the account when a customer withdraws. */
export interface TransactionCharges {
  /** Ordinary savings accounts. */
  savingsWithdrawal: WithdrawalCharge
  /** Target savings accounts. */
  targetWithdrawal: WithdrawalCharge
}

/**
 * Who qualifies for a loan and for how much. Applies to every loan product, on top
 * of the product's own amounts, tenors and guarantor rule.
 */
export interface LoanEligibilityPolicy {
  /** When off, only the product's rules and the customer's records are checked. */
  enabled: boolean
  /**
   * block: applications that fail are refused.
   * advise: the result is shown to staff and the approver, who decide.
   */
  enforcement: 'block' | 'advise'
  /** How long someone must have been a customer. */
  minMembershipDays: number
  /** Savings the customer must hold before borrowing. */
  minSavings: Kobo
  /** Lend up to this many times what the customer has saved, e.g. "3.00"; null for no such limit. */
  savingsMultiplier: string | null
  /** Which balances count as savings. */
  savingsAccountTypes: Exclude<AccountType, 'loan'>[]
  /** Deposits or thrift contributions needed in the last 90 days, to show regular saving. */
  minDepositsInWindow: number
  /**
   * Installments, as a monthly figure, may take at most this percent of what the
   * customer paid in each month on average over the last 90 days. Null for no such limit.
   */
  maxRepaymentPercent: string | null
  /** A BVN on record is needed to apply. Checked even with the policy off. Older servers leave it out (required). */
  requireBvn?: boolean
  /** A next of kin on record is needed to apply. Checked even with the policy off. Older servers leave it out (required). */
  requireNextOfKin?: boolean
  /** Refuse customers who have had a loan written off. */
  blockAfterWriteOff: boolean
  /** Top-ups: the current loan may be at most this many days in arrears. */
  topUpMaxDaysInArrears: number
  /** Top-ups: at least this percent of the current loan must be repaid, e.g. "50.00". */
  topUpMinRepaidPercent: string
}

export interface BusinessSettings {
  businessName: string
  address: string
  phone: string
  email: string
  registrationNumber: string
  /** Sender ID shown on SMS, at most 11 characters. */
  smsSenderId: string
  /** 0 = Sunday … 6 = Saturday */
  workingDays: number[]
  holidays: Holiday[]
  largeWithdrawalThreshold: Kobo
  transactionCharges: TransactionCharges
  loanEligibility: LoanEligibilityPolicy
  accountNumberFormat: AccountNumberFormat
  reversalWindowDays: number
  fieldSyncMaxAgeDays: number
  smsTemplates: SmsTemplate[]
  rolePermissions: Record<Role, Permission[]>
  updatedAt: IsoDateTime
  updatedByName: string | null
  /** One-off data upgrades already applied (internal). */
  migrations?: string[]
}

export type SettingsInput = Partial<Omit<BusinessSettings, 'updatedAt' | 'updatedByName'>>

export interface AuditEntry {
  id: Id
  at: IsoDateTime
  actorId: Id | null
  actorName: string
  actorRole: Role | null
  /** e.g. "loan.approve", "customer.create", "auth.login" */
  action: string
  entityType: string
  entityId: Id | null
  summary: string
  branchId: Id | null
  ipAddress: string
  userAgent: string
}

export interface AuditListParams extends ListParams {
  actor?: Id
  action?: string
  entityType?: string
  branch?: Id
  dateFrom?: IsoDate
  dateTo?: IsoDate
}

// ── Reports ───────────────────────────────────────────────────────────────

export interface ReportColumn {
  key: string
  label: string
  /** Money cells are decimal strings, like every amount from the API. */
  type: 'text' | 'number' | 'money' | 'percent' | 'date' | 'phone'
}

export type ReportCell = string | number | null

export interface ReportResult {
  key: string
  title: string
  generatedAt: IsoDateTime
  period: { from: IsoDate; to: IsoDate } | null
  columns: ReportColumn[]
  rows: Record<string, ReportCell>[]
  totals: Record<string, ReportCell> | null
  notes: string[]
}

export interface ReportQuery {
  dateFrom?: IsoDate
  dateTo?: IsoDate
  branch?: Id
  officer?: Id
  accountNumber?: string
  minDays?: number
}
