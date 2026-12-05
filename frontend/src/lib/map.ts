import type { LngLatBoundsLike, PaddingOptions } from 'mapbox-gl'

import type { LonLat, PlannedRoute } from '@/types/api'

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
  routeLabels: 'route-labels',
  routeLabelText: 'route-label-text',
} as const

/** Extra bottom padding keeps fitted routes clear of the heatmap controls. */
export const FIT_PADDING: PaddingOptions = { top: 56, right: 56, bottom: 250, left: 56 }
/** Phones: a shorter map and a smaller controls panel. */
export const FIT_PADDING_COMPACT: PaddingOptions = { top: 40, right: 32, bottom: 150, left: 32 }
const COMPACT_QUERY = '(max-width: 639px)'

export function fitPadding(): PaddingOptions {
  return window.matchMedia(COMPACT_QUERY).matches ? FIT_PADDING_COMPACT : FIT_PADDING
}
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

/**
 * Point `fraction` of the way along a line (planar distance in degrees is fine for placing
 * a label). Different fractions per route keep labels apart where routes overlap.
 */
export function pointAlong(coordinates: LonLat[], fraction: number): LonLat | null {
  const lengths = coordinates.slice(1).map(([lon, lat], i) => {
    const [prevLon, prevLat] = coordinates[i] ?? [lon, lat]
    return Math.hypot(lon - prevLon, lat - prevLat)
  })
  let remaining = lengths.reduce((sum, length) => sum + length, 0) * fraction
  for (const [i, length] of lengths.entries()) {
    const start = coordinates[i]
    const end = coordinates[i + 1]
    if (!start || !end) break
    if (remaining <= length) {
      const t = length === 0 ? 0 : remaining / length
      return [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]
    }
    remaining -= length
  }
  return coordinates.at(-1) ?? null
}
