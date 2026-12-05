import { useState } from 'react'
import Map, { NavigationControl, Popup, type MapMouseEvent } from 'react-map-gl/mapbox'

import { CheckpointLayer, type CheckpointProperties } from '@/components/map/CheckpointLayer'
import { CheckpointPopup } from '@/components/map/CheckpointPopup'
import { MapLegend } from '@/components/map/MapLegend'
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
  children?: React.ReactNode
}

interface PopupTarget {
  routeId: string
  index: number
}

const INTERACTIVE_LAYERS = [LAYER_IDS.checkpoints, LAYER_IDS.routeCasing]

export function TripMap({
  routes,
  selectedRouteId,
  hoveredRouteId,
  onSelectRoute,
  onHoverRoute,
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
    if (feature?.layer?.id === LAYER_IDS.routeCasing) {
      onSelectRoute((feature.properties as { id: string }).id)
    }
  }

  function handleMouseMove(event: MapMouseEvent) {
    const feature = event.features?.[0]
    setCursor(feature ? 'pointer' : '')
    onHoverRoute(
      feature?.layer?.id === LAYER_IDS.routeCasing
        ? (feature.properties as { id: string }).id
        : null,
    )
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
      <div className="pointer-events-none absolute top-2.5 left-2.5 lg:top-auto lg:bottom-8">
        <MapLegend />
      </div>
    </Map>
  )
}
