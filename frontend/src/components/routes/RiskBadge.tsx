import { Badge } from '@/components/ui/badge'
import { riskColor, riskLabel } from '@/lib/risk'
import { cn } from '@/lib/utils'
import type { RiskLevel } from '@/types/api'

interface RiskBadgeProps {
  level: RiskLevel | null
  children?: React.ReactNode
  className?: string
}

/** Badge tinted with the shared risk colour; text stays dark for contrast. */
export function RiskBadge({ level, children, className }: RiskBadgeProps) {
  const color = riskColor(level)
  return (
    <Badge
      variant="outline"
      className={cn('gap-1.5 font-medium', className)}
      style={{ borderColor: color, backgroundColor: `${color}1a` }}
    >
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {children ?? riskLabel(level)}
    </Badge>
  )
}
