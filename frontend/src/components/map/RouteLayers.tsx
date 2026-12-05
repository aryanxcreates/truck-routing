import type { FeatureCollection, LineString, Point } from 'geojson'
import type { ExpressionSpecification, LineLayerSpecification } from 'mapbox-gl'
import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/mapbox'

import { ACCENT_COLOR, CASING_COLOR, LAYER_IDS, ROUTE_COLOR, ROUTE_HOVER_COLOR } from '@/lib/map'
import type { PlannedRoute } from '@/types/api'

interface RouteLayersProps {
  routes: PlannedRoute[]
  selectedRouteId: string | null
  hoveredRouteId: string | null
}

type LineLayout = NonNullable<LineLayerSpecification['layout']>
type LinePaint = NonNullable<LineLayerSpecification['paint']>

const ORIGIN_COLOR = '#ffffff'
const DESTINATION_COLOR = '#0f172a'

/**
 * All routes share one source; selection and hover only change paint expressions, so the
 * geometry is uploaded to the GPU once per plan.
 */
export function RouteLayers({ routes, selectedRouteId, hoveredRouteId }: RouteLayersProps) {
  const lines = useMemo<FeatureCollection<LineString, { id: string }>>(
    () => ({
      type: 'FeatureCollection',
      features: routes.map((route) => ({
        type: 'Feature',
        geometry: route.geometry,
        properties: { id: route.id },
      })),
    }),
    [routes],
  )

  const endpoints = useMemo<FeatureCollection<Point, { kind: string; label: string }>>(() => {
    const coordinates = routes[0]?.geometry.coordinates ?? []
    const first = coordinates[0]
    const last = coordinates.at(-1)
    if (!first || !last) return { type: 'FeatureCollection', features: [] }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: first },
          properties: { kind: 'origin', label: 'Origin' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: last },
          properties: { kind: 'destination', label: 'Destination' },
        },
      ],
    }
  }, [routes])

  const { casingPaint, linePaint, layout } = useMemo(() => {
    const isSelected: ExpressionSpecification = ['==', ['get', 'id'], selectedRouteId ?? '']
    const isHovered: ExpressionSpecification = ['==', ['get', 'id'], hoveredRouteId ?? '']
    const lineLayout: LineLayout = {
      'line-join': 'round',
      'line-cap': 'round',
      'line-sort-key': ['case', isSelected, 2, isHovered, 1, 0],
    }
    const casing: LinePaint = {
      'line-color': CASING_COLOR,
      'line-width': ['case', isSelected, 10, isHovered, 8, 6],
    }
    const line: LinePaint = {
      'line-color': ['case', isSelected, ACCENT_COLOR, isHovered, ROUTE_HOVER_COLOR, ROUTE_COLOR],
      'line-width': ['case', isSelected, 5.5, isHovered, 4.5, 3],
    }
    return { layout: lineLayout, casingPaint: casing, linePaint: line }
  }, [selectedRouteId, hoveredRouteId])

  return (
    <>
      <Source id="routes" type="geojson" data={lines}>
        <Layer id={LAYER_IDS.routeCasing} type="line" layout={layout} paint={casingPaint} />
        <Layer id={LAYER_IDS.routeLine} type="line" layout={layout} paint={linePaint} />
      </Source>
      <Source id="endpoints" type="geojson" data={endpoints}>
        <Layer
          id={LAYER_IDS.endpoints}
          type="circle"
          paint={{
            'circle-radius': 7,
            'circle-color': ['match', ['get', 'kind'], 'origin', ORIGIN_COLOR, DESTINATION_COLOR],
            'circle-stroke-width': 3,
            'circle-stroke-color': [
              'match',
              ['get', 'kind'],
              'origin',
              DESTINATION_COLOR,
              ORIGIN_COLOR,
            ],
          }}
        />
        <Layer
          id={LAYER_IDS.endpointLabels}
          type="symbol"
          layout={{
            'text-field': ['get', 'label'],
            'text-size': 12,
            'text-offset': [0, 1.4],
            'text-anchor': 'top',
            'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
          }}
          paint={{
            'text-color': DESTINATION_COLOR,
            'text-halo-color': '#ffffff',
            'text-halo-width': 1.5,
          }}
        />
      </Source>
    </>
  )
}
