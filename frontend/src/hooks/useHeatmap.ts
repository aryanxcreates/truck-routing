import { useQuery } from '@tanstack/react-query'

import { api } from '@/lib/api'
import type { TripPlan, TripPlanRequest } from '@/types/api'

/** Loads the corridor heatmap after a plan arrives, so routes render first. */
export function useHeatmap(request: TripPlanRequest | undefined, plan: TripPlan | undefined) {
  return useQuery({
    queryKey: ['heatmap', request],
    queryFn: ({ signal }) => {
      if (!request || !plan) throw new Error('A trip plan is required for the heatmap.')
      return api.heatmap(
        {
          departure_time: request.departure_time,
          load_weight_lb: request.load_weight_lb,
          routes: plan.routes.map((route) => route.geometry.coordinates),
        },
        signal,
      )
    },
    enabled: Boolean(request && plan),
    staleTime: Infinity,
    retry: 1,
  })
}
