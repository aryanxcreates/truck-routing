import { ShieldCheck } from 'lucide-react'

import { RiskBadge } from '@/components/routes/RiskBadge'
import { RiskStrip } from '@/components/routes/RiskStrip'
import { formatMiles } from '@/lib/format'
import { levelForValue, RISK_LEVELS, riskBadgeLabel, riskColor, riskLabel } from '@/lib/risk'
import type { PlannedRoute, RiskLevel } from '@/types/api'

interface RouteRiskSummaryProps {
  route: PlannedRoute
}

/** Levels the ranking cares about most, shown as chips only when the route has any. */
const DANGER_LEVELS: readonly RiskLevel[] = ['no_travel', 'severe', 'high']
const MAX_RISK_VALUE = RISK_LEVELS.length - 1

/** Every level (plus "no forecast") that actually occurs on the route, with its miles. */
function milesKey(route: PlannedRoute): { level: RiskLevel | null; miles: number }[] {
  const miles = route.metrics.miles_by_level
  const known = RISK_LEVELS.map((level) => ({ level, miles: miles[level] }))
  return [...known, { level: null, miles: miles.unknown }].filter((entry) => entry.miles > 0)
}

export function RouteRiskSummary({ route }: RouteRiskSummaryProps) {
  const { metrics } = route
  const average = metrics.average_risk
  const overall = average === null ? null : levelForValue(average)
  const dangers = DANGER_LEVELS.filter((level) => metrics.miles_by_level[level] > 0)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <RiskBadge level={overall}>
          {overall ? `Mostly ${riskBadgeLabel(overall).toLowerCase()}` : riskBadgeLabel(overall)}
        </RiskBadge>
        {dangers.map((level) => (
          <RiskBadge key={level} level={level}>
            {formatMiles(metrics.miles_by_level[level])} {riskLabel(level).toLowerCase()}
          </RiskBadge>
        ))}
        {dangers.length === 0 && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-green-600" aria-hidden />
            No high or severe miles
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-medium">Weather risk along the route</span>
          {average !== null && (
            <span
              className="text-muted-foreground tabular-nums"
              title="Distance-weighted average: 0 = Low, 1 = Moderate, 2 = High, 3 = Severe, 4 = No Travel"
            >
              avg {average.toFixed(2)} / {MAX_RISK_VALUE}
            </span>
          )}
        </div>
        <RiskStrip checkpoints={route.checkpoints} totalMiles={metrics.distance_miles} />
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>Start</span>
          <span>Destination</span>
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label="Miles by risk level">
          {milesKey(route).map(({ level, miles }) => (
            <li key={level ?? 'unknown'} className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: riskColor(level) }}
                aria-hidden
              />
              <span className="text-muted-foreground">{riskLabel(level)}</span>
              <span className="font-medium tabular-nums">{formatMiles(miles)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
