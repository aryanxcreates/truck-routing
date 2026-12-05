import { Clock, Flag, MoveHorizontal, ShieldCheck, TriangleAlert } from 'lucide-react'

import { RouteRiskSummary } from '@/components/routes/RouteRiskSummary'
import { Badge } from '@/components/ui/badge'
import { formatDayTime, formatDuration, formatMiles } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PlannedRoute } from '@/types/api'

interface RouteCardProps {
  route: PlannedRoute
  /** Why this route was recommended; only set on the recommended route. */
  reason: string | undefined
  /** Every route has No Travel miles: the top route is only the least risky. */
  allUnsafe: boolean
  selected: boolean
  onSelect: (routeId: string) => void
  onHover: (routeId: string | null) => void
}

export function RouteCard({
  route,
  reason,
  allUnsafe,
  selected,
  onSelect,
  onHover,
}: RouteCardProps) {
  const { metrics } = route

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
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Same letter badge as the route's label on the map. */}
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
              selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
            )}
            aria-hidden
          >
            {route.id}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Route {route.id}</p>
            <p className="truncate font-semibold" title={route.name}>
              {route.name}
            </p>
          </div>
        </div>
        {route.recommended &&
          (allUnsafe ? (
            <Badge variant="destructive" className="shrink-0 gap-1">
              <TriangleAlert aria-hidden /> Least risky
            </Badge>
          ) : (
            <Badge className="shrink-0 gap-1">
              <ShieldCheck aria-hidden /> Recommended
            </Badge>
          ))}
      </div>

      {reason && (
        <p
          className={cn(
            'rounded-md px-2.5 py-1.5 text-xs',
            allUnsafe ? 'bg-destructive/10 text-destructive' : 'bg-primary/5 text-primary',
          )}
        >
          <span className="font-medium">Why: </span>
          {reason}
        </p>
      )}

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

      <RouteRiskSummary route={route} />
    </button>
  )
}
