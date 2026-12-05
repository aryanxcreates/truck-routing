import { CloudRain, Snowflake, Wind } from 'lucide-react'

import { RiskBadge } from '@/components/routes/RiskBadge'
import { formatDayTime, formatValue } from '@/lib/format'
import { riskBadgeLabel } from '@/lib/risk'
import type { Checkpoint } from '@/types/api'

interface CheckpointPopupProps {
  routeName: string
  checkpoint: Checkpoint
}

export function CheckpointPopup({ routeName, checkpoint }: CheckpointPopupProps) {
  const gust = checkpoint.gust_mph === null ? '' : ` (gusts ${checkpoint.gust_mph.toFixed(0)})`

  return (
    <div className="w-64 space-y-3 p-3 text-sm">
      <div className="pr-6">
        <p className="font-semibold">Mile {checkpoint.mile_marker.toFixed(1)}</p>
        <p className="truncate text-xs text-muted-foreground" title={routeName}>
          {routeName}
        </p>
        <p className="text-xs text-muted-foreground">Arrives {formatDayTime(checkpoint.eta)}</p>
      </div>
      <div className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">Risk on arrival</span>
        <RiskBadge level={checkpoint.risk_level}>{riskBadgeLabel(checkpoint.risk_level)}</RiskBadge>
      </div>
      {checkpoint.forecast_available ? (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <Wind className="size-3.5" aria-hidden /> Wind
            </dt>
            <dd>
              {formatValue(checkpoint.wind_mph, 'mph', 0)}
              {gust}
            </dd>
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <CloudRain className="size-3.5" aria-hidden /> Rain
            </dt>
            <dd>{formatValue(checkpoint.rain_in_hr, 'in/hr', 2)}</dd>
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <Snowflake className="size-3.5" aria-hidden /> Snow
            </dt>
            <dd>{formatValue(checkpoint.snow_in_hr, 'in/hr', 2)}</dd>
          </dl>
          {checkpoint.reasons.length > 0 ? (
            <ul className="space-y-1 border-t pt-2 text-xs">
              {checkpoint.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : (
            <p className="border-t pt-2 text-xs text-muted-foreground">
              All conditions within low-risk limits.
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          The truck reaches this point after the forecast ends, so it is not scored.
        </p>
      )}
    </div>
  )
}
