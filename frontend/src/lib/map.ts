import type { LngLatBoundsLike, PaddingOptions } from 'mapbox-gl'

import type { PlannedRoute } from '@/types/api'

export const MAP_ID = 'tripMap'
export const MAP_STYLE = 'mapbox://styles/mapbox/light-v11'
export const INITIAL_VIEW = { longitude: -98.5, latitude: 39.5, zoom: 3.5 }

export const ACCENT_COLOR = '#2563eb'
export const ROUTE_COLOR = '#94a3b8'
export const ROUTE_HOVER_COLOR = '#475569'
export const CASING_COLOR = '#ffffff'

export const LAYER_IDS = {
  heatmap: 'weather-heatmap',
  routeCasing: 'route-casing',
  routeLine: 'route-line',
  checkpoints: 'checkpoints',
  endpoints: 'endpoints',
  endpointLabels: 'endpoint-labels',
} as const

/** Extra bottom padding keeps fitted routes clear of the heatmap controls. */
export const FIT_PADDING: PaddingOptions = { top: 56, right: 56, bottom: 190, left: 56 }
export const FIT_DURATION_MS = 800

export function routeBounds(routes: PlannedRoute[]): LngLatBoundsLike | null {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const route of routes) {
    for (const [lon, lat] of route.geometry.coordinates) {
      west = Math.min(west, lon)
      east = Math.max(east, lon)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
  }
  return Number.isFinite(west) ? [west, south, east, north] : null
}
