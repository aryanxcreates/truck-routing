import { useState } from 'react'

import {
  addRecentTrip,
  readRecentTrips,
  type RecentTrip,
  tripKey,
  writeRecentTrips,
} from '@/lib/recentTrips'
import type { TripPlanRequest } from '@/types/api'

/** Trips this browser planned before, kept in localStorage (no account needed). */
export function useRecentTrips() {
  const [trips, setTrips] = useState<RecentTrip[]>(readRecentTrips)

  function update(next: RecentTrip[]) {
    setTrips(next)
    writeRecentTrips(next)
  }

  return {
    trips,
    add: (request: TripPlanRequest) => {
      update(addRecentTrip(trips, request))
    },
    remove: (trip: RecentTrip) => {
      update(trips.filter((existing) => tripKey(existing) !== tripKey(trip)))
    },
    clear: () => {
      update([])
    },
  }
}
