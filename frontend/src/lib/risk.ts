import type { ExpressionSpecification } from 'mapbox-gl'

import type { RiskLevel } from '@/types/api'

/** Single source of truth for risk labels and colours (badges, strip, map, legend, heatmap). */
export const RISK_LEVELS: readonly RiskLevel[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  severe: '#ef4444',
  no_travel: '#7e22ce',
}

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

export const UNKNOWN_RISK_COLOR = '#9ca3af'
export const UNKNOWN_RISK_LABEL = 'No forecast'

export function riskColor(level: RiskLevel | null): string {
  return level ? RISK_COLORS[level] : UNKNOWN_RISK_COLOR
}

export function riskLabel(level: RiskLevel | null): string {
  return level ? RISK_LABELS[level] : UNKNOWN_RISK_LABEL
}

/** Badge text for an overall rating: "High risk", but "No Travel" and "No forecast" as-is. */
export function riskBadgeLabel(level: RiskLevel | null): string {
  if (level === null || level === 'no_travel') return riskLabel(level)
  return `${RISK_LABELS[level]} risk`
}

/** Level for a distance-weighted average risk value (0–4), rounded to the nearest level. */
export function levelForValue(value: number): RiskLevel {
  const index = Math.min(Math.round(value), RISK_LEVELS.length - 1)
  return RISK_LEVELS[index] ?? 'low'
}

/** Mapbox `match` expression colouring features by a string risk property. */
export function riskColorExpression(property: string): ExpressionSpecification {
  return [
    'match',
    ['get', property],
    ...RISK_LEVELS.flatMap((level) => [level, RISK_COLORS[level]]),
    UNKNOWN_RISK_COLOR,
  ] as ExpressionSpecification
}
