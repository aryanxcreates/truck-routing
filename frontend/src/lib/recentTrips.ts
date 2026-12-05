import { z } from 'zod'

import { CHECKPOINT_INTERVALS } from '@/lib/constants'
import type { CheckpointInterval, TripPlanRequest } from '@/types/api'

const STORAGE_KEY = 'safetruckrouting:recent-trips'
const MAX_RECENT_TRIPS = 5

const placeSchema = z.object({ label: z.string(), lat: z.number(), lon: z.number() })

/** Validated on read: localStorage may hold anything (old versions, manual edits). */
const recentTripSchema = z.object({
  origin: placeSchema,
  destination: placeSchema,
  loadWeightLb: z.number(),
  checkpointIntervalMiles: z.custom<CheckpointInterval>((value) =>
    CHECKPOINT_INTERVALS.includes(value as CheckpointInterval),
  ),
  searchedAt: z.iso.datetime(),
})

export type RecentTrip = z.infer<typeof recentTripSchema>

/** Same origin + destination counts as the same trip; the newest search replaces it. */
export function tripKey(trip: Pick<RecentTrip, 'origin' | 'destination'>): string {
  return `${trip.origin.label}→${trip.destination.label}`
}

export function readRecentTrips(): RecentTrip[] {
  try {
    const parsed = z
      .array(recentTripSchema)
      .safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'))
    return parsed.success ? parsed.data : []
  } catch {
    return [] // corrupt JSON or storage disabled
  }
}

export function writeRecentTrips(trips: RecentTrip[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trips))
  } catch {
    // Storage full or disabled (private mode): recent trips are a convenience, not required.
  }
}

/** Newest first, without duplicates, capped at MAX_RECENT_TRIPS. */
export function addRecentTrip(trips: RecentTrip[], request: TripPlanRequest): RecentTrip[] {
  const trip: RecentTrip = {
    origin: request.origin,
    destination: request.destination,
    loadWeightLb: request.load_weight_lb,
    checkpointIntervalMiles: request.checkpoint_interval_miles,
    searchedAt: new Date().toISOString(),
  }
  const others = trips.filter((existing) => tripKey(existing) !== tripKey(trip))
  return [trip, ...others].slice(0, MAX_RECENT_TRIPS)
}
