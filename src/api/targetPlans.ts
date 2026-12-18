import { toDecimal } from '@/lib/money'
import type { Id, Paginated, SeasonSummary, TargetPlan, TargetPlanInput } from '@/types'
import { api } from './client'
import { decodePage } from './decode'
import { decode, type WireSeasonSummary, type WireTargetPlan } from './decoders'

export const targetPlanKeys = {
  all: ['target-plans'] as const,
  list: (status?: TargetPlan['status']) =>
    [...targetPlanKeys.all, 'list', status ?? 'all'] as const,
  members: (id: Id) => [...targetPlanKeys.all, 'members', id] as const,
}

function encode(input: Partial<TargetPlanInput>) {
  return {
    ...input,
    contributionAmount:
      input.contributionAmount === undefined ? undefined : toDecimal(input.contributionAmount),
  }
}

/** Target savings plans (food savings, school fees and the like). */
export const targetPlansApi = {
  async list(status?: TargetPlan['status']): Promise<Paginated<TargetPlan>> {
    const page = await api.get<Paginated<WireTargetPlan>>('/target-plans/', {
      query: { pageSize: 100, status },
    })
    return decodePage(page, decode.targetPlan)
  },
  async create(input: TargetPlanInput): Promise<TargetPlan> {
    return decode.targetPlan(await api.post<WireTargetPlan>('/target-plans/', encode(input)))
  },
  async update(id: Id, input: Partial<TargetPlanInput>): Promise<TargetPlan> {
    return decode.targetPlan(await api.patch<WireTargetPlan>(`/target-plans/${id}/`, encode(input)))
  },
  /** Everyone on the plan and where each stands. */
  async members(id: Id): Promise<SeasonSummary<TargetPlan>> {
    return decode.targetSummary(
      await api.get<WireSeasonSummary<WireTargetPlan>>(`/target-plans/${id}/members/`),
    )
  },
}
