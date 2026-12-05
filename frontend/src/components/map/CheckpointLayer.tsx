import type { FeatureCollection, Point } from 'geojson'
import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/mapbox'

import { LAYER_IDS } from '@/lib/map'
import { riskColorExpression } from '@/lib/risk'
import type { PlannedRoute } from '@/types/api'

export interface CheckpointProperties {
  routeId: string
  index: number
  risk: string
}

interface CheckpointLayerProps {
  routes: PlannedRoute[]
  selectedRouteId: string | null
}

const UNKNOWN = 'unknown'

/** Every route's checkpoints in one source; a filter shows only the selected route's. */
export function CheckpointLayer({ routes, selectedRouteId }: CheckpointLayerProps) {
  const data = useMemo<FeatureCollection<Point, CheckpointProperties>>(
    () => ({
      type: 'FeatureCollection',
      features: routes.flatMap((route) =>
        route.checkpoints.map((checkpoint) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [checkpoint.lon, checkpoint.lat] },
          properties: {
            routeId: route.id,
            index: checkpoint.index,
            risk: checkpoint.risk_level ?? UNKNOWN,
          },
        })),
      ),
    }),
    [routes],
  )

  return (
    <Source id="checkpoints" type="geojson" data={data}>
      <Layer
        id={LAYER_IDS.checkpoints}
        type="circle"
        filter={['==', ['get', 'routeId'], selectedRouteId ?? '']}
        paint={{
          'circle-color': riskColorExpression('risk'),
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3, 7, 5.5, 11, 8],
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 1, 7, 1.5],
          'circle-stroke-color': '#ffffff',
        }}
      />
    </Source>
  )
}
