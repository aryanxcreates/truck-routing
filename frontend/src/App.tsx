import { useState } from 'react'
import { useMap } from 'react-map-gl/mapbox'

import { AppShell } from '@/components/layout/AppShell'
import { TripMap } from '@/components/map/TripMap'
import { WeatherHeatmap } from '@/components/map/WeatherHeatmap'
import { RouteList } from '@/components/routes/RouteList'
import { TripForm } from '@/components/trip-form/TripForm'
import { useHeatmap } from '@/hooks/useHeatmap'
import { useRecentTrips } from '@/hooks/useRecentTrips'
import { useTripPlan } from '@/hooks/useTripPlan'
import { FIT_DURATION_MS, fitPadding, MAP_ID, routeBounds } from '@/lib/map'
import type { PlannedRoute, TripPlanRequest } from '@/types/api'

const NO_ROUTES: PlannedRoute[] = []

export default function App() {
  const tripPlan = useTripPlan()
  const plan = tripPlan.data
  const routes = plan?.routes ?? NO_ROUTES
  const heatmap = useHeatmap(tripPlan.variables, plan)
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null)
  const [formCollapsed, setFormCollapsed] = useState(false)
  const recentTrips = useRecentTrips()
  const { [MAP_ID]: map } = useMap()

  function fitTo(target: PlannedRoute[]) {
    const bounds = routeBounds(target)
    if (bounds) map?.fitBounds(bounds, { padding: fitPadding(), duration: FIT_DURATION_MS })
  }

  async function planTrip(request: TripPlanRequest) {
    const result = await tripPlan.mutateAsync(request)
    recentTrips.add(request)
    setSelectedRouteId(result.routes[0]?.id ?? null)
    setFormCollapsed(true)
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
          <TripForm
            onSubmit={planTrip}
            collapsed={formCollapsed}
            onExpand={() => {
              setFormCollapsed(false)
            }}
            recentTrips={recentTrips.trips}
            onRemoveRecentTrip={recentTrips.remove}
            onClearRecentTrips={recentTrips.clear}
          />
          <RouteList
            plan={plan}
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
          isLoading={tripPlan.isPending}
        >
          {plan && (
            <WeatherHeatmap
              heatmap={heatmap.data}
              isLoading={heatmap.isFetching}
              isError={heatmap.isError}
              onRetry={() => void heatmap.refetch()}
            />
          )}
        </TripMap>
      }
    />
  )
}
