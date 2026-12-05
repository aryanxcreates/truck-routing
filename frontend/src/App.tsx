import { AppShell } from '@/components/layout/AppShell'
import { TripForm } from '@/components/trip-form/TripForm'
import { useTripPlan } from '@/hooks/useTripPlan'

export default function App() {
  const tripPlan = useTripPlan()

  return (
    <AppShell
      sidebar={<TripForm onSubmit={tripPlan.mutateAsync} />}
      map={<div className="h-full bg-muted" />}
    />
  )
}
