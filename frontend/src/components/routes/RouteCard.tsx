import { Clock, Flag, MoveHorizontal, ShieldCheck } from 'lucide-react'

import { RiskBadge } from '@/components/routes/RiskBadge'
import { RiskStrip } from '@/components/routes/RiskStrip'
import { Badge } from '@/components/ui/badge'
import { formatDayTime, formatDuration, formatMiles } from '@/lib/format'
import { levelForValue } from '@/lib/risk'
import { cn } from '@/lib/utils'
import type { PlannedRoute } from '@/types/api'

interface RouteCardProps {
  route: PlannedRoute
  selected: boolean
  onSelect: (routeId: string) => void
  onHover: (routeId: string | null) => void
}

export function RouteCard({ route, selected, onSelect, onHover }: RouteCardProps) {
  const { metrics } = route
  const miles = metrics.miles_by_level
  const average = metrics.average_risk

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        onSelect(route.id)
      }}
      onMouseEnter={() => {
        onHover(route.id)
      }}
      onMouseLeave={() => {
        onHover(null)
      }}
      onFocus={() => {
        onHover(route.id)
      }}
      onBlur={() => {
        onHover(null)
      }}
      className={cn(
        'w-full space-y-3 rounded-xl bg-card p-4 text-left text-sm ring-1 ring-foreground/10 transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50',
        selected && 'ring-2 ring-primary',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Route {route.id}</p>
          <p className="truncate font-semibold" title={route.name}>
            {route.name}
          </p>
        </div>
        {route.recommended && (
          <Badge className="shrink-0 gap-1">
            <ShieldCheck aria-hidden /> Recommended
          </Badge>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="flex items-center gap-1 text-muted-foreground">
            <MoveHorizontal className="size-3.5" aria-hidden /> Distance
          </dt>
          <dd className="font-medium">{formatMiles(metrics.distance_miles)}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-muted-foreground">
            <Clock className="size-3.5" aria-hidden /> Drive time
          </dt>
          <dd className="font-medium">{formatDuration(metrics.duration_hours)}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-muted-foreground">
            <Flag className="size-3.5" aria-hidden /> Arrival
          </dt>
          <dd className="font-medium">{formatDayTime(metrics.arrival_time)}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-1.5">
        <RiskBadge level={miles.severe > 0 ? 'severe' : 'low'}>
          Severe {formatMiles(miles.severe)}
        </RiskBadge>
        <RiskBadge level={miles.high > 0 ? 'high' : 'low'}>
          High {formatMiles(miles.high)}
        </RiskBadge>
        <RiskBadge level={average === null ? null : levelForValue(average)}>
          Avg risk {average === null ? 'n/a' : average.toFixed(2)}
        </RiskBadge>
        {miles.no_travel > 0 && (
          <RiskBadge level="no_travel">No Travel {formatMiles(miles.no_travel)}</RiskBadge>
        )}
      </div>

      <RiskStrip checkpoints={route.checkpoints} totalMiles={metrics.distance_miles} />
      {miles.unknown > 0 && (
        <p className="text-xs text-muted-foreground">
          {formatMiles(miles.unknown)} beyond the forecast window (not scored)
        </p>
      )}
    </button>
  )
}
