import { HEATMAP_METRICS, type HeatmapMetric } from '@/lib/heatmap'
import {
  RISK_COLORS,
  RISK_LABELS,
  RISK_LEVELS,
  UNKNOWN_RISK_COLOR,
  UNKNOWN_RISK_LABEL,
} from '@/lib/risk'

interface HeatmapLegendProps {
  metric: HeatmapMetric
}

const RISK_ITEMS = [
  ...RISK_LEVELS.map((level) => ({ label: RISK_LABELS[level], color: RISK_COLORS[level] })),
  { label: UNKNOWN_RISK_LABEL, color: UNKNOWN_RISK_COLOR },
]

/** Same stops as the heatmap colour ramp in lib/heatmap.ts. */
const RAMP_GRADIENT = `linear-gradient(to right, ${RISK_COLORS.low} 0%, ${RISK_COLORS.moderate} 30%, ${RISK_COLORS.high} 50%, ${RISK_COLORS.severe} 75%, ${RISK_COLORS.no_travel} 100%)`

/**
 * Risk colours explain both the checkpoint dots and the risk heatmap. For wind, rain and
 * snow the heatmap is a scale from calm to that condition's No Travel threshold. Hidden on
 * phones, where the map is small and the route cards already show the risk colours.
 */
export function HeatmapLegend({ metric }: HeatmapLegendProps) {
  const config = HEATMAP_METRICS[metric]

  return (
    <div className="space-y-2 border-t pt-2.5 text-[11px] max-sm:hidden">
      <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Risk levels">
        {RISK_ITEMS.map(({ label, color }) => (
          <li key={label} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full ring-1 ring-white"
              style={{ backgroundColor: color }}
              aria-hidden
            />
            {label}
          </li>
        ))}
      </ul>
      {metric !== 'risk' && (
        <div className="space-y-1">
          <div className="h-2 rounded-full opacity-80" style={{ background: RAMP_GRADIENT }} />
          <div className="flex justify-between text-muted-foreground tabular-nums">
            <span>{config.label} 0</span>
            <span>
              {config.max}+ {config.unit} (No Travel)
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
