import { formatDistanceToNow } from 'date-fns'
import { ArrowRight, History, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatNumber, shortPlace } from '@/lib/format'
import { type RecentTrip, tripKey } from '@/lib/recentTrips'

interface RecentTripsProps {
  trips: RecentTrip[]
  onSelect: (trip: RecentTrip) => void
  onRemove: (trip: RecentTrip) => void
  onClear: () => void
}

/** Google Maps-style history: one click refills the form with a past trip. */
export function RecentTrips({ trips, onSelect, onRemove, onClear }: RecentTripsProps) {
  if (trips.length === 0) return null

  return (
    <section className="space-y-1 border-t pt-3" aria-labelledby="recent-trips-title">
      <div className="flex items-center justify-between">
        <h3 id="recent-trips-title" className="text-xs font-medium text-muted-foreground">
          Recent trips
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={onClear}
        >
          Clear
        </Button>
      </div>
      <ul className="-mx-2">
        {trips.map((trip) => (
          <li key={tripKey(trip)} className="group relative">
            <button
              type="button"
              onClick={() => {
                onSelect(trip)
              }}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2 pr-9 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground group-hover:bg-background">
                <History className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 truncate text-sm font-medium">
                  {shortPlace(trip.origin.label)}
                  <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                  {shortPlace(trip.destination.label)}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatNumber(trip.loadWeightLb)} lb · every {trip.checkpointIntervalMiles} mi ·{' '}
                  {formatDistanceToNow(trip.searchedAt, { addSuffix: true })}
                </span>
              </span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
              onClick={() => {
                onRemove(trip)
              }}
              aria-label={`Remove ${shortPlace(trip.origin.label)} to ${shortPlace(trip.destination.label)} from recent trips`}
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
