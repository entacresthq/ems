import { useCallback, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { customersApi } from '@/api/customers'
import { loanProductsApi } from '@/api/loans'
import { staffApi } from '@/api/staff'
import { thriftPlansApi } from '@/api/thriftPlans'
import { useCurrentUser } from '@/features/auth/AuthProvider'
import { SMS_READY } from '@/lib/features'
import { hasPermission } from '@/lib/permissions'
import { GUIDE_STEPS, type AutoCheck, type GuideStep, type StepId } from './steps'

/**
 * What the MD has ticked off, and whether they hid the guide. Kept in this browser, per
 * business: a convenience, not a record. Steps backed by real data don't depend on it.
 */
interface Saved {
  checked: StepId[]
  hidden: boolean
}

const EMPTY: Saved = { checked: [], hidden: false }
const listeners = new Set<() => void>()
const cache = new Map<string, { raw: string | null; value: Saved }>()

function read(key: string): Saved {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    // Private windows and blocked storage: start fresh.
  }
  const hit = cache.get(key)
  if (hit && hit.raw === raw) return hit.value
  let value = EMPTY
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<Saved>) : null
    if (parsed)
      value = {
        checked: Array.isArray(parsed.checked) ? parsed.checked : [],
        hidden: !!parsed.hidden,
      }
  } catch {
    value = EMPTY
  }
  cache.set(key, { raw, value })
  return value
}

function write(key: string, next: Saved) {
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    cache.set(key, { raw: null, value: next })
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

const count = (n: number | undefined) => (n === undefined ? undefined : n > 0)

export function useSetupGuide() {
  const user = useCurrentUser()
  const key = `ems.setup-guide.${user.business?.id ?? 'local'}`
  const saved = useSyncExternalStore(subscribe, () => read(key))
  const steps = GUIDE_STEPS.filter(
    (s) => (SMS_READY || s.id !== 'sms') && hasPermission(user, s.permission),
  )
  const wants = (check: AutoCheck) => steps.some((s) => s.auto === check)

  const fresh = { staleTime: 0, retry: false } as const
  const staff = useQuery({
    queryKey: ['setup-guide', 'staff'],
    queryFn: () => staffApi.list({ pageSize: 1 }),
    enabled: wants('staff'),
    ...fresh,
  })
  const thrift = useQuery({
    queryKey: ['setup-guide', 'thrift'],
    queryFn: () => thriftPlansApi.list(),
    enabled: wants('thrift'),
    ...fresh,
  })
  const loans = useQuery({
    queryKey: ['setup-guide', 'loans'],
    queryFn: () => loanProductsApi.list(),
    enabled: wants('loans'),
    ...fresh,
  })
  const customers = useQuery({
    queryKey: ['setup-guide', 'customers'],
    queryFn: () => customersApi.list({ pageSize: 1 }),
    enabled: wants('customer'),
    ...fresh,
  })
  const auto: Record<AutoCheck, boolean | undefined> = {
    // The MD is staff number one; done once someone else is added.
    staff: staff.data && staff.data.count > 1,
    thrift: count(thrift.data?.count),
    loans: count(loans.data?.count),
    customer: count(customers.data?.count),
  }

  const isDone = (step: GuideStep) =>
    (step.auto ? auto[step.auto] === true : false) || saved.checked.includes(step.id)

  const setChecked = useCallback(
    (id: StepId, on: boolean) => {
      const now = read(key)
      const checked = now.checked.filter((x) => x !== id)
      write(key, { ...now, checked: on ? [...checked, id] : checked })
    },
    [key],
  )
  const setHidden = useCallback((hidden: boolean) => write(key, { ...read(key), hidden }), [key])

  const done = steps.filter(isDone).length
  return {
    steps,
    isDone,
    /** Still finding out whether the data-backed steps are done. */
    loading: [staff, thrift, loans, customers].some((q) => q.isLoading),
    done,
    total: steps.length,
    hidden: saved.hidden,
    setChecked,
    setHidden,
  }
}
