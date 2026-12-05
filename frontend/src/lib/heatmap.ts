import type { FeatureCollection, Point } from 'geojson'
import type { ExpressionSpecification, HeatmapLayerSpecification } from 'mapbox-gl'

import { RISK_COLORS } from '@/lib/risk'
import type { Heatmap } from '@/types/api'

export type HeatmapMetric = 'risk' | 'wind' | 'rain' | 'snow'

interface MetricConfig {
  label: string
  /** Unit of the raw values, for the legend; empty for the unitless risk scale. */
  unit: string
  /** Feature property prefix: `k12` is the risk value at hour 12. */
  prefix: string
  /** Value that maps to full weight: the No Travel threshold, so colours match the risk table. */
  max: number
}

export const HEATMAP_METRICS: Record<HeatmapMetric, MetricConfig> = {
  risk: { label: 'Risk', unit: '', prefix: 'k', max: 4 },
  wind: { label: 'Wind', unit: 'mph', prefix: 'w', max: 55 },
  rain: { label: 'Rain', unit: 'in/hr', prefix: 'r', max: 1 },
  snow: { label: 'Snow', unit: 'in/hr', prefix: 's', max: 3 },
}

const METRIC_KEYS = Object.keys(HEATMAP_METRICS) as HeatmapMetric[]

/** Points with data but calm conditions still get a faint tint, so coverage is visible. */
const MIN_WEIGHT = 0.1
const HEATMAP_OPACITY = 0.75
const RADIUS_SCALE = 1.4 // kernel radius relative to grid spacing; >1 blends neighbours
const METERS_PER_DEGREE_LAT = 111_320
const EARTH_CIRCUMFERENCE_M = 40_075_016.686
const TILE_SIZE_PX = 512
const MAX_RADIUS_ZOOM = 9 // larger radii get expensive; beyond this the radius stays fixed

function withAlpha(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`
}

/** Transparent → green → yellow → orange → red → purple, using the shared risk colours. */
export const HEATMAP_COLOR_RAMP: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['heatmap-density'],
  0,
  'rgba(0, 0, 0, 0)',
  0.02,
  withAlpha(RISK_COLORS.low, 0.3),
  0.3,
  withAlpha(RISK_COLORS.moderate, 0.6),
  0.5,
  withAlpha(RISK_COLORS.high, 0.7),
  0.75,
  withAlpha(RISK_COLORS.severe, 0.8),
  1,
  withAlpha(RISK_COLORS.no_travel, 0.85),
]

export function propertyKey(metric: HeatmapMetric, hour: number): string {
  return `${HEATMAP_METRICS[metric].prefix}${hour}`
}

/** 0 where there is no forecast, otherwise MIN_WEIGHT..1 scaled by the metric's threshold. */
export function weightExpression(metric: HeatmapMetric, hour: number): ExpressionSpecification {
  const key = propertyKey(metric, hour)
  const normalized: ExpressionSpecification = [
    'min',
    1,
    ['/', ['get', key], HEATMAP_METRICS[metric].max],
  ]
  return ['case', ['has', key], ['+', MIN_WEIGHT, ['*', 1 - MIN_WEIGHT, normalized]], 0]
}

/**
 * One feature per grid point with flat numeric properties for every metric and hour
 * (`w0..w48`, `r0..r48`, `s0..s48`, `k0..k48`). Built once; the slider only swaps which
 * property the paint expression reads. Missing forecast hours are simply omitted.
 */
export function heatmapToGeoJson(heatmap: Heatmap): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: heatmap.points.map(([lat, lon], pointIndex) => {
      const properties: Record<string, number> = {}
      for (const metric of METRIC_KEYS) {
        const row = heatmap[metric][pointIndex] ?? []
        row.forEach((value, hour) => {
          if (value !== null) properties[propertyKey(metric, hour)] = value
        })
      }
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties }
    }),
  }
}

/** Grid spacing in metres, from the smallest gap between distinct grid latitudes. */
export function gridSpacingMeters(heatmap: Heatmap): number {
  const latitudes = [...new Set(heatmap.points.map(([lat]) => lat))].sort((a, b) => a - b)
  let smallest = Infinity
  for (let index = 1; index < latitudes.length; index += 1) {
    smallest = Math.min(smallest, (latitudes[index] ?? 0) - (latitudes[index - 1] ?? 0))
  }
  const degrees = Number.isFinite(smallest) ? smallest : 0.25
  return degrees * METERS_PER_DEGREE_LAT
}

/** Radius that covers the same ground distance at every zoom (pixels double per zoom level). */
export function radiusExpression(spacingMeters: number, latitude: number): ExpressionSpecification {
  const metersPerPixelAtZoom0 =
    (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180)) / TILE_SIZE_PX
  const radiusAtZoom0 = (spacingMeters * RADIUS_SCALE) / metersPerPixelAtZoom0
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    0,
    radiusAtZoom0,
    MAX_RADIUS_ZOOM,
    radiusAtZoom0 * 2 ** MAX_RADIUS_ZOOM,
  ]
}

export function heatmapPaint(
  heatmap: Heatmap,
  metric: HeatmapMetric,
  hour: number,
): NonNullable<HeatmapLayerSpecification['paint']> {
  const latitude = heatmap.points[0]?.[0] ?? 0
  return {
    'heatmap-weight': weightExpression(metric, hour),
    'heatmap-radius': radiusExpression(gridSpacingMeters(heatmap), latitude),
    'heatmap-color': HEATMAP_COLOR_RAMP,
    'heatmap-opacity': HEATMAP_OPACITY,
  }
}
