import { MapPinned } from 'lucide-react'

import { PlanNotices } from '@/components/routes/PlanNotices'
import { RouteCard } from '@/components/routes/RouteCard'
import { Skeleton } from '@/components/ui/skeleton'
import type { TripPlan } from '@/types/api'

interface RouteListProps {
  plan: TripPlan | undefined
  isLoading: boolean
  selectedRouteId: string | null
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
}

const SKELETON_COUNT = 3

export function RouteList({
  plan,
  isLoading,
  selectedRouteId,
  onSelectRoute,
  onHoverRoute,
}: RouteListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading routes">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <div key={index} className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-2 w-full" />
          </div>
        ))}
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MapPinned className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium">Compare routes by weather risk</p>
          <p className="text-xs text-muted-foreground">
            We check the forecast at every checkpoint for the moment your truck gets there, then
            recommend the route with the least severe weather.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <PlanNotices plan={plan} />
      <ul className="space-y-3" aria-label="Route options">
        {plan.routes.map((route) => (
          <li key={route.id}>
            <RouteCard
              route={route}
              reason={route.recommended ? plan.recommendation_reason : undefined}
              allUnsafe={plan.all_routes_unsafe}
              selected={route.id === selectedRouteId}
              onSelect={onSelectRoute}
              onHover={onHoverRoute}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
