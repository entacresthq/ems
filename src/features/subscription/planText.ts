import type { Plan } from '@/api/subscription'

export function branchText(plan: Plan) {
  if (plan.maxBranches === null) return 'Unlimited branches'
  return plan.maxBranches === 1 ? '1 branch' : `Up to ${plan.maxBranches} branches`
}

/** e.g. "2 staff · 50 customers". Leaves out a limit an older server doesn't send. */
export function peopleText(plan: Plan) {
  const parts: string[] = []
  if (plan.maxStaff !== undefined)
    parts.push(plan.maxStaff === null ? 'Unlimited staff' : `Up to ${plan.maxStaff} staff`)
  if (plan.maxCustomers !== undefined)
    parts.push(
      plan.maxCustomers === null
        ? 'unlimited customers'
        : `${plan.maxCustomers.toLocaleString('en-NG')} customers`,
    )
  return parts.join(' · ')
}

/** Businesses that need other limits talk to Entacrest, who set up a plan just for them. */
export const CUSTOM_PLAN_URL = `https://wa.me/2348068535646?text=${encodeURIComponent(
  'Hello Entacrest, I’d like a custom EMS plan for my business.',
)}`
