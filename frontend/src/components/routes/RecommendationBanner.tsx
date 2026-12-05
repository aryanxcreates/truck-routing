import { ShieldCheck, TriangleAlert } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { TripPlan } from '@/types/api'

interface RecommendationBannerProps {
  plan: TripPlan
}

export function RecommendationBanner({ plan }: RecommendationBannerProps) {
  const best = plan.routes[0]
  if (!best) return null

  if (plan.all_routes_unsafe) {
    return (
      <Alert variant="destructive">
        <TriangleAlert aria-hidden />
        <AlertTitle>No safe route at this departure time</AlertTitle>
        <AlertDescription>
          Every route crosses No Travel conditions. Consider delaying departure. Least risky: Route{' '}
          {best.id} ({plan.recommendation_reason.toLowerCase()}).
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert className="border-primary/30 bg-primary/5">
      <ShieldCheck className="text-primary" aria-hidden />
      <AlertTitle>
        Take Route {best.id} {best.name}
      </AlertTitle>
      <AlertDescription>{plan.recommendation_reason}</AlertDescription>
    </Alert>
  )
}
