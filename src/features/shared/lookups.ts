import { useQuery } from '@tanstack/react-query'
import { officerKeys, officersApi } from '@/api/officers'
import { targetPlanKeys, targetPlansApi } from '@/api/targetPlans'
import { thriftPlanKeys, thriftPlansApi } from '@/api/thriftPlans'
import type { Id, TargetPlan, ThriftPlan } from '@/types'

/** Officers for pickers, limited to a branch when one is chosen. */
export function useOfficers(branchId: Id | null, enabled = true) {
  return useQuery({
    queryKey: officerKeys.list(branchId),
    queryFn: () => officersApi.list(branchId),
    select: (page) => page.results,
    staleTime: 5 * 60_000,
    enabled,
  })
}

export function useTargetPlans(status?: TargetPlan['status']) {
  return useQuery({
    queryKey: targetPlanKeys.list(status),
    queryFn: () => targetPlansApi.list(status),
    select: (page) => page.results,
    staleTime: 5 * 60_000,
  })
}

export function useThriftPlans(status?: ThriftPlan['status']) {
  return useQuery({
    queryKey: thriftPlanKeys.list(status),
    queryFn: () => thriftPlansApi.list(status),
    select: (page) => page.results,
    staleTime: 5 * 60_000,
  })
}
