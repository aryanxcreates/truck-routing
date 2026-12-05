import {
  RISK_COLORS,
  RISK_LABELS,
  RISK_LEVELS,
  UNKNOWN_RISK_COLOR,
  UNKNOWN_RISK_LABEL,
} from '@/lib/risk'

const ITEMS = [
  ...RISK_LEVELS.map((level) => ({ label: RISK_LABELS[level], color: RISK_COLORS[level] })),
  { label: UNKNOWN_RISK_LABEL, color: UNKNOWN_RISK_COLOR },
]

export function MapLegend() {
  return (
    <div className="pointer-events-auto rounded-lg bg-background/95 p-2.5 text-xs shadow-md ring-1 ring-foreground/10 backdrop-blur">
      <p className="mb-1.5 font-medium">Checkpoint risk</p>
      <ul className="space-y-1">
        {ITEMS.map(({ label, color }) => (
          <li key={label} className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-full ring-1 ring-white"
              style={{ backgroundColor: color }}
              aria-hidden
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  )
}
