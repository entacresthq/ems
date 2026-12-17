import type { Permission } from '@/types'

/**
 * The setup guide: what a new business should set, in a safe order. Settings that signup
 * fills with defaults are "review" steps the MD ticks off; the rest tick themselves off
 * from real data (`auto`).
 */

export type StepId =
  | 'business'
  | 'calendar'
  | 'limits'
  | 'accounts'
  | 'sms'
  | 'branches'
  | 'roles'
  | 'staff'
  | 'thrift'
  | 'loans'
  | 'customer'

export type AutoCheck = 'staff' | 'thrift' | 'loans' | 'customer'

export interface GuideStep {
  id: StepId
  group: 'Your business' | 'Your team' | 'What you offer' | 'Go live'
  title: string
  /** Why it matters, in one sentence. */
  why: string
  /** Where "Show me" goes. */
  path: string
  /** The `data-tour` value of the thing to point at on that page. */
  target: string
  tips: string[]
  permission: Permission
  /** Done when this data exists; otherwise the MD marks it as checked. */
  auto?: AutoCheck
  /** Some businesses never need it (a thrift-only business doesn't lend). */
  optional?: string
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'business',
    group: 'Your business',
    title: 'Check your business details',
    why: 'Your name, address and phone number appear on receipts, statements and customer links.',
    path: '/settings?section=business',
    target: 'settings-section',
    permission: 'settings.manage',
    tips: [
      'Make sure the registered name is the one your customers know. It is printed on every receipt.',
      'Add your registration number if you have one.',
      'Set the SMS sender ID to the name registered with your SMS provider. Until then, texts go out as “EMS”.',
      'Click “Save business details”.',
    ],
  },
  {
    id: 'calendar',
    group: 'Your business',
    title: 'Set your working days and holidays',
    why: 'Loan repayments never fall due on a day you are closed, so these decide every repayment date.',
    path: '/settings?section=calendar',
    target: 'settings-section',
    permission: 'settings.manage',
    tips: [
      'Tick the days your office opens.',
      'Check the public holidays and add any days your business closes.',
      'Save before you give out the first loan. Schedules are worked out when a loan is created.',
    ],
  },
  {
    id: 'limits',
    group: 'Your business',
    title: 'Set limits and charges',
    why: 'Large withdrawals wait for a manager to approve them, which protects you against mistakes and fraud.',
    path: '/settings?section=limits',
    target: 'settings-section',
    permission: 'settings.manage',
    tips: [
      '“Withdrawals that need approval”: set the amount above which a manager must approve.',
      '“Reversals allowed for”: how many days staff can ask to reverse a transaction.',
      '“Field collections sync within”: how long an officer’s phone may hold collections offline.',
      'Then open “Transaction charges” to set any fee on savings withdrawals.',
    ],
  },
  {
    id: 'accounts',
    group: 'Your business',
    title: 'Choose your account number format',
    why: 'Do this before opening the first account. Accounts keep the number they were opened with.',
    path: '/settings?section=accounts',
    target: 'settings-section',
    permission: 'settings.manage',
    tips: [
      'Choose a short prefix, like your initials, or leave it empty.',
      'Choose which parts to include: branch code, product code and year.',
      'Check the example number under the form, then save.',
    ],
  },
  {
    id: 'sms',
    group: 'Your business',
    title: 'Check the SMS messages customers get',
    why: 'Customers get a text for deposits, repayments and reminders. Each text costs money, so send only what helps.',
    path: '/settings?section=sms',
    target: 'settings-section',
    permission: 'settings.manage',
    tips: [
      'Read each message and change the wording if you like. The preview shows what customers will see.',
      'Switch off any message you don’t want to send.',
      'Keep the sign-in code message on. Staff need it to sign in.',
    ],
  },
  {
    id: 'branches',
    group: 'Your team',
    title: 'Set up your branches and areas',
    why: 'Customers belong to a branch, and areas help officers plan their routes. Working from one office? Head office is your branch until you add another.',
    path: '/branches',
    target: 'branches-add',
    permission: 'branches.manage',
    tips: [
      '“Headquarters” was created for you. Open it to correct its name and phone number, and add your areas.',
      'Click “Add branch” for each other office you run.',
      'Add the areas each branch covers, such as markets and streets, so customers can be grouped by route.',
    ],
  },
  {
    id: 'roles',
    group: 'Your team',
    title: 'Check what each role can do',
    why: 'Staff can only do what their role allows, so check the defaults before you add people.',
    path: '/settings?section=roles',
    target: 'settings-section',
    permission: 'staff.permissions',
    tips: [
      'Open each role and read what it allows.',
      'Give each role only what the job needs. Fewer people able to approve and reverse means fewer mistakes.',
      'Nobody can approve their own request, whatever their role.',
    ],
  },
  {
    id: 'staff',
    group: 'Your team',
    title: 'Add your staff',
    why: 'Each person signs in with their own email, so the audit log shows who did what.',
    path: '/staff',
    target: 'staff-add',
    permission: 'staff.permissions',
    auto: 'staff',
    optional:
      'Skip this if you work alone. You look after your customers until you add account officers.',
    tips: [
      'Click “Add staff member”, then choose their role and branch.',
      'EMS shows a temporary password once. Give it to them in person or by phone. They choose their own at first sign-in.',
      'Account officers collect in the field from their phones at ems.entacrest.com/field.',
    ],
  },
  {
    id: 'thrift',
    group: 'What you offer',
    title: 'Create your thrift plans',
    why: 'A plan sets the contribution, how often it is paid, the cycle length and your commission. Customers can only join plans you create.',
    path: '/thrift-plans',
    target: 'thrift-new',
    permission: 'thrift_plans.manage',
    auto: 'thrift',
    tips: [
      'Click “New plan”.',
      'Set the contribution, how often it is paid (daily, weekly or monthly) and how long a cycle runs.',
      'Set your commission. EMS shows what the customer is paid out at the end of the cycle.',
    ],
  },
  {
    id: 'loans',
    group: 'What you offer',
    title: 'Create your loan products',
    why: 'Interest, fees, tenor and repayment frequency come from the product, so every loan is priced the same way.',
    path: '/loan-products',
    target: 'loan-products-new',
    permission: 'loan_products.manage',
    auto: 'loans',
    optional: 'Skip this if you don’t give loans.',
    tips: [
      'Click “New product”, then set the interest, fees, tenor and repayment frequency.',
      'Then open Settings › Loan eligibility to decide who may borrow and how much.',
    ],
  },
  {
    id: 'customer',
    group: 'Go live',
    title: 'Register your first customer',
    why: 'With everything above set, you are ready to take customers.',
    path: '/customers',
    target: 'customers-new',
    permission: 'customers.create',
    auto: 'customer',
    tips: [
      'Click “Add customer”. Have their BVN, photo and next of kin ready.',
      'Open a savings, target or thrift account for them.',
      'Send them their customer link from their page so they can check their balance at any time.',
    ],
  },
]

export function guideHref(step: GuideStep) {
  return `${step.path}${step.path.includes('?') ? '&' : '?'}guide=${step.id}`
}
