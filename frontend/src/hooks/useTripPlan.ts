import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import { api } from '@/lib/api'

/** Plans a trip and reports the outcome (success, notices, warnings, errors) as toasts. */
export function useTripPlan() {
  return useMutation({
    mutationFn: api.planTrip,
    onSuccess: (plan) => {
      const count = plan.routes.length
      toast.success(`${count} ${count === 1 ? 'route' : 'routes'} analysed`)
      if (plan.notice) toast.info(plan.notice)
      for (const warning of plan.warnings) toast.warning(warning)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
}
