import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import { api } from '@/lib/api'

/** Plans a trip; failures appear as a toast, notices and warnings inline with the results. */
export function useTripPlan() {
  return useMutation({
    mutationFn: api.planTrip,
    onError: (error) => {
      toast.error(error.message)
    },
  })
}
