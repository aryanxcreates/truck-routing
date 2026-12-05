import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import Map, { NavigationControl, Popup, type MapMouseEvent } from 'react-map-gl/mapbox'

import { CheckpointLayer, type CheckpointProperties } from '@/components/map/CheckpointLayer'
import { CheckpointPopup } from '@/components/map/CheckpointPopup'
import { RouteLabels } from '@/components/map/RouteLabels'
import { RouteLayers } from '@/components/map/RouteLayers'
import { MAPBOX_TOKEN } from '@/lib/config'
import { INITIAL_VIEW, LAYER_IDS, MAP_ID, MAP_STYLE } from '@/lib/map'
import type { PlannedRoute } from '@/types/api'

interface TripMapProps {
  routes: PlannedRoute[]
  selectedRouteId: string | null
  hoveredRouteId: string | null
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
  /** A plan is being computed: dim the map and say so. */
  isLoading: boolean
  children?: React.ReactNode
}

interface PopupTarget {
  routeId: string
  index: number
}

const INTERACTIVE_LAYERS = [LAYER_IDS.checkpoints, LAYER_IDS.routeLabels, LAYER_IDS.routeCasing]
/** Layers whose features carry a route `id`: clicking selects, hovering highlights. */
const ROUTE_LAYERS: readonly string[] = [LAYER_IDS.routeLabels, LAYER_IDS.routeCasing]

/** The route under the pointer (its line or its letter badge), if any. */
function routeIdAt(event: MapMouseEvent): string | null {
  const feature = event.features?.[0]
  return feature?.layer && ROUTE_LAYERS.includes(feature.layer.id)
    ? (feature.properties as { id: string }).id
    : null
}

export function TripMap({
  routes,
  selectedRouteId,
  hoveredRouteId,
  onSelectRoute,
  onHoverRoute,
  isLoading,
  children,
}: TripMapProps) {
  const [popup, setPopup] = useState<PopupTarget | null>(null)
  const [cursor, setCursor] = useState('')

  const popupRoute = routes.find((route) => route.id === popup?.routeId)
  const popupCheckpoint =
    popup && popup.routeId === selectedRouteId ? popupRoute?.checkpoints[popup.index] : undefined

  function handleClick(event: MapMouseEvent) {
    const feature = event.features?.[0]
    if (feature?.layer?.id === LAYER_IDS.checkpoints) {
      const { routeId, index } = feature.properties as CheckpointProperties
      setPopup({ routeId, index })
      return
    }
    setPopup(null)
    const routeId = routeIdAt(event)
    if (routeId) onSelectRoute(routeId)
  }

  function handleMouseMove(event: MapMouseEvent) {
    const feature = event.features?.[0]
    setCursor(feature ? 'pointer' : '')
    onHoverRoute(routeIdAt(event))
  }

  return (
    <Map
      id={MAP_ID}
      mapboxAccessToken={MAPBOX_TOKEN}
      initialViewState={INITIAL_VIEW}
      mapStyle={MAP_STYLE}
      interactiveLayerIds={INTERACTIVE_LAYERS}
      cursor={cursor}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        onHoverRoute(null)
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <NavigationControl position="top-right" showCompass={false} />
      {children}
      <RouteLayers
        routes={routes}
        selectedRouteId={selectedRouteId}
        hoveredRouteId={hoveredRouteId}
      />
      <CheckpointLayer routes={routes} selectedRouteId={selectedRouteId} />
      <RouteLabels
        routes={routes}
        selectedRouteId={selectedRouteId}
        hoveredRouteId={hoveredRouteId}
      />
      {popupRoute && popupCheckpoint && (
        <Popup
          longitude={popupCheckpoint.lon}
          latitude={popupCheckpoint.lat}
          anchor="bottom"
          offset={12}
          maxWidth="none"
          closeOnClick={false}
          onClose={() => {
            setPopup(null)
          }}
        >
          <CheckpointPopup
            routeName={`Route ${popupRoute.id} ${popupRoute.name}`}
            checkpoint={popupCheckpoint}
          />
        </Popup>
      )}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/40 backdrop-blur-[1px]">
          <p
            className="flex items-center gap-2 rounded-full bg-background px-4 py-2 text-sm font-medium shadow-lg ring-1 ring-foreground/10"
            role="status"
          >
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
            Checking the forecast along each route…
          </p>
        </div>
      )}
    </Map>
  )
}
