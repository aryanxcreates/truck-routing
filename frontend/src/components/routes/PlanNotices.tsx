import { Info, TriangleAlert } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { TripPlan } from '@/types/api'

interface PlanNoticesProps {
  plan: TripPlan
}

/** The backend lists the "no safe route" warning too; the alert below already says it. */
const UNSAFE_WARNING_PREFIX = 'No safe route'

/** Messages about the plan as a whole, shown above the route cards. */
export function PlanNotices({ plan }: PlanNoticesProps) {
  const warnings = plan.warnings.filter((warning) => !warning.startsWith(UNSAFE_WARNING_PREFIX))

  return (
    <>
      {plan.all_routes_unsafe && (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden />
          <AlertTitle>No safe route at this departure time</AlertTitle>
          <AlertDescription>
            Every route crosses No Travel conditions. Consider delaying departure.
          </AlertDescription>
        </Alert>
      )}
      {warnings.map((warning) => (
        <p key={warning} className="flex gap-2 text-xs text-amber-700">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden /> {warning}
        </p>
      ))}
      {plan.notice && (
        <p className="flex gap-2 text-xs text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          {plan.notice} Mapbox only returns alternatives that are genuinely different.
        </p>
      )}
    </>
  )
}
