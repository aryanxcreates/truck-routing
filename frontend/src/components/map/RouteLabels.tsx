import type { FeatureCollection, Point } from 'geojson'
import type { ExpressionSpecification } from 'mapbox-gl'
import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/mapbox'

import { ACCENT_COLOR, LAYER_IDS, ROUTE_HOVER_COLOR, pointAlong } from '@/lib/map'
import type { PlannedRoute } from '@/types/api'

interface RouteLabelsProps {
  routes: PlannedRoute[]
  selectedRouteId: string | null
  hoveredRouteId: string | null
}

/** Where along each route its letter sits; staggered so overlapping routes don't stack. */
const LABEL_FRACTIONS = [0.5, 0.4, 0.6]

/** A letter badge ("A", "B", "C") on each route, matching the route cards. */
export function RouteLabels({ routes, selectedRouteId, hoveredRouteId }: RouteLabelsProps) {
  const data = useMemo<FeatureCollection<Point, { id: string }>>(
    () => ({
      type: 'FeatureCollection',
      features: routes.flatMap((route, index) => {
        const point = pointAlong(route.geometry.coordinates, LABEL_FRACTIONS[index] ?? 0.5)
        return point
          ? [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: point },
                properties: { id: route.id },
              },
            ]
          : []
      }),
    }),
    [routes],
  )

  const isSelected: ExpressionSpecification = ['==', ['get', 'id'], selectedRouteId ?? '']
  const isHovered: ExpressionSpecification = ['==', ['get', 'id'], hoveredRouteId ?? '']

  return (
    <Source id="route-labels" type="geojson" data={data}>
      <Layer
        id={LAYER_IDS.routeLabels}
        type="circle"
        paint={{
          'circle-radius': ['case', isSelected, 13, 11],
          'circle-color': ['case', isSelected, ACCENT_COLOR, '#ffffff'],
          'circle-stroke-width': 2,
          'circle-stroke-color': [
            'case',
            isSelected,
            '#ffffff',
            isHovered,
            ROUTE_HOVER_COLOR,
            '#94a3b8',
          ],
        }}
      />
      <Layer
        id={LAYER_IDS.routeLabelText}
        type="symbol"
        layout={{
          'text-field': ['get', 'id'],
          'text-size': 12,
          'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        }}
        paint={{ 'text-color': ['case', isSelected, '#ffffff', '#0f172a'] }}
      />
    </Source>
  )
}
