import { useState } from 'react'
import { useMap } from 'react-map-gl/mapbox'

import { AppShell } from '@/components/layout/AppShell'
import { TripMap } from '@/components/map/TripMap'
import { RecommendationBanner } from '@/components/routes/RecommendationBanner'
import { RouteList } from '@/components/routes/RouteList'
import { TripForm } from '@/components/trip-form/TripForm'
import { useTripPlan } from '@/hooks/useTripPlan'
import { FIT_DURATION_MS, FIT_PADDING, MAP_ID, routeBounds } from '@/lib/map'
import type { PlannedRoute, TripPlanRequest } from '@/types/api'

const NO_ROUTES: PlannedRoute[] = []

export default function App() {
  const tripPlan = useTripPlan()
  const plan = tripPlan.data
  const routes = plan?.routes ?? NO_ROUTES
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null)
  const { [MAP_ID]: map } = useMap()

  function fitTo(target: PlannedRoute[]) {
    const bounds = routeBounds(target)
    if (bounds) map?.fitBounds(bounds, { padding: FIT_PADDING, duration: FIT_DURATION_MS })
  }

  async function planTrip(request: TripPlanRequest) {
    const result = await tripPlan.mutateAsync(request)
    setSelectedRouteId(result.routes[0]?.id ?? null)
    fitTo(result.routes)
  }

  function selectRoute(routeId: string) {
    setSelectedRouteId(routeId)
    const route = routes.find((candidate) => candidate.id === routeId)
    if (route) fitTo([route])
  }

  return (
    <AppShell
      sidebar={
        <>
          <TripForm onSubmit={planTrip} />
          {plan && <RecommendationBanner plan={plan} />}
          <RouteList
            routes={plan?.routes}
            isLoading={tripPlan.isPending}
            selectedRouteId={selectedRouteId}
            onSelectRoute={selectRoute}
            onHoverRoute={setHoveredRouteId}
          />
        </>
      }
      map={
        <TripMap
          routes={routes}
          selectedRouteId={selectedRouteId}
          hoveredRouteId={hoveredRouteId}
          onSelectRoute={selectRoute}
          onHoverRoute={setHoveredRouteId}
        />
      }
    />
  )
}
