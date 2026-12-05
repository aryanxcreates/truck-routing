import { useMemo } from 'react'

import { formatMiles } from '@/lib/format'
import { riskColor, riskLabel } from '@/lib/risk'
import type { Checkpoint, RiskLevel } from '@/types/api'

interface RiskStripProps {
  checkpoints: Checkpoint[]
  totalMiles: number
}

interface Run {
  level: RiskLevel | null
  startMile: number
  miles: number
}

/** Merge consecutive checkpoints with the same level so the strip renders few elements. */
function toRuns(checkpoints: Checkpoint[]): Run[] {
  const runs: Run[] = []
  for (const checkpoint of checkpoints) {
    if (checkpoint.segment_miles <= 0) continue
    const last = runs.at(-1)
    if (last && last.level === checkpoint.risk_level) {
      last.miles += checkpoint.segment_miles
    } else {
      runs.push({
        level: checkpoint.risk_level,
        startMile: checkpoint.mile_marker,
        miles: checkpoint.segment_miles,
      })
    }
  }
  return runs
}

/** Thin bar split by segment miles and coloured by risk: where along the route the danger is. */
export function RiskStrip({ checkpoints, totalMiles }: RiskStripProps) {
  const runs = useMemo(() => toRuns(checkpoints), [checkpoints])
  if (totalMiles <= 0) return null

  return (
    <div
      className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={`Risk along the route: ${runs
        .map((run) => `${riskLabel(run.level)} for ${formatMiles(run.miles)}`)
        .join(', ')}`}
    >
      {runs.map((run) => (
        <div
          key={run.startMile}
          className="h-full"
          style={{
            width: `${((run.miles / totalMiles) * 100).toFixed(3)}%`,
            backgroundColor: riskColor(run.level),
          }}
          title={`Mile ${run.startMile.toFixed(0)}–${(run.startMile + run.miles).toFixed(0)}: ${riskLabel(run.level)}`}
        />
      ))}
    </div>
  )
}
