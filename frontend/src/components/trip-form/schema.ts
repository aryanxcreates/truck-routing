import { formatISO } from 'date-fns'
import { z } from 'zod'

import {
  CHECKPOINT_INTERVALS,
  DEPARTURE_STEP_MINUTES,
  MAX_DEPARTURE_AHEAD_DAYS,
  MAX_DEPARTURE_PAST_MINUTES,
  MAX_LOAD_LB,
  MIN_LOAD_LB,
  MS_PER_DAY,
  MS_PER_MINUTE,
} from '@/lib/constants'
import { formatNumber } from '@/lib/format'
import type { CheckpointInterval, TripPlanRequest } from '@/types/api'

const placeSchema = z.object({ label: z.string(), lat: z.number(), lon: z.number() })

/** Accepts `null` as the empty form value but only outputs a chosen place. */
function requiredPlace(message: string) {
  return placeSchema.nullable().transform((place, ctx) => {
    if (place) return place
    ctx.addIssue({ code: 'custom', message })
    return z.NEVER
  })
}

export const tripFormSchema = z
  .object({
    origin: requiredPlace('Choose an origin from the suggestions'),
    destination: requiredPlace('Choose a destination from the suggestions'),
    departure: z
      .date({ error: 'Choose a departure date and time' })
      .refine((date) => date.getTime() >= Date.now() - MAX_DEPARTURE_PAST_MINUTES * MS_PER_MINUTE, {
        error: `Departure cannot be more than ${MAX_DEPARTURE_PAST_MINUTES} minutes in the past`,
      })
      .refine((date) => date.getTime() <= Date.now() + MAX_DEPARTURE_AHEAD_DAYS * MS_PER_DAY, {
        error: `Departure must be within the next ${MAX_DEPARTURE_AHEAD_DAYS} days`,
      }),
    loadWeightLb: z
      .number({ error: 'Enter the load weight' })
      .int('Use whole pounds')
      .min(MIN_LOAD_LB, `Load must be at least ${MIN_LOAD_LB} lb`)
      .max(MAX_LOAD_LB, `Load cannot exceed ${formatNumber(MAX_LOAD_LB)} lb`),
    checkpointIntervalMiles: z.custom<CheckpointInterval>((value) =>
      CHECKPOINT_INTERVALS.includes(value as CheckpointInterval),
    ),
  })
  .refine(
    ({ origin, destination }) => origin.lat !== destination.lat || origin.lon !== destination.lon,
    { error: 'Destination must be different from the origin', path: ['destination'] },
  )

export type TripFormInput = z.input<typeof tripFormSchema>
export type TripFormValues = z.output<typeof tripFormSchema>

/** Backend field name → form field name, for mapping 400 responses onto inputs. */
export const SERVER_FIELD_MAP: Record<string, keyof TripFormInput> = {
  origin: 'origin',
  destination: 'destination',
  departure_time: 'departure',
  load_weight_lb: 'loadWeightLb',
  checkpoint_interval_miles: 'checkpointIntervalMiles',
}

/** Now, rounded up to the next quarter hour. */
export function defaultDeparture(now = new Date()): Date {
  const step = DEPARTURE_STEP_MINUTES * MS_PER_MINUTE
  return new Date(Math.ceil(now.getTime() / step) * step)
}

export function toPlanRequest(values: TripFormValues): TripPlanRequest {
  return {
    origin: values.origin,
    destination: values.destination,
    departure_time: formatISO(values.departure),
    load_weight_lb: values.loadWeightLb,
    checkpoint_interval_miles: values.checkpointIntervalMiles,
  }
}
