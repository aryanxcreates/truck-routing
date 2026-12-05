import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, ArrowUpDown, Loader2, Pencil, Route } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'

import {
  defaultDeparture,
  SERVER_FIELD_MAP,
  toPlanRequest,
  tripFormSchema,
  type TripFormInput,
  type TripFormValues,
} from '@/components/trip-form/schema'
import { DepartureTimePicker } from '@/components/trip-form/DepartureTimePicker'
import { PlaceAutocomplete } from '@/components/trip-form/PlaceAutocomplete'
import { RecentTrips } from '@/components/trip-form/RecentTrips'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ApiError } from '@/lib/api'
import {
  CHECKPOINT_INTERVALS,
  DEFAULT_CHECKPOINT_INTERVAL,
  DEFAULT_LOAD_LB,
  HEAVY_LOAD_LB,
  VERY_HEAVY_LOAD_LB,
} from '@/lib/constants'
import { formatFullDate, formatNumber, formatTime, shortPlace } from '@/lib/format'
import type { RecentTrip } from '@/lib/recentTrips'
import type { TripPlanRequest } from '@/types/api'

interface TripFormProps {
  /** Resolves when the plan arrives; rejects with an ApiError on failure. */
  onSubmit: (request: TripPlanRequest) => Promise<unknown>
  /** Show a one-line trip summary instead of the fields (after a plan arrives). */
  collapsed: boolean
  onExpand: () => void
  /** Past trips from this browser, newest first. */
  recentTrips: RecentTrip[]
  onRemoveRecentTrip: (trip: RecentTrip) => void
  onClearRecentTrips: () => void
}

function loadHint(load: number): string {
  if (load > VERY_HEAVY_LOAD_LB) {
    return `Over ${formatNumber(VERY_HEAVY_LOAD_LB)} lb: 35–44 mph winds count as Severe and 45+ mph as No Travel.`
  }
  if (load > HEAVY_LOAD_LB) {
    return `Over ${formatNumber(HEAVY_LOAD_LB)} lb: 45–54 mph winds count as No Travel.`
  }
  return `Loads over ${formatNumber(HEAVY_LOAD_LB)} lb and ${formatNumber(VERY_HEAVY_LOAD_LB)} lb face stricter wind limits.`
}

export function TripForm({
  onSubmit,
  collapsed,
  onExpand,
  recentTrips,
  onRemoveRecentTrip,
  onClearRecentTrips,
}: TripFormProps) {
  const form = useForm<TripFormInput, unknown, TripFormValues>({
    resolver: zodResolver(tripFormSchema),
    mode: 'onChange',
    defaultValues: {
      origin: null,
      destination: null,
      departure: defaultDeparture(),
      loadWeightLb: DEFAULT_LOAD_LB,
      checkpointIntervalMiles: DEFAULT_CHECKPOINT_INTERVAL,
    },
  })
  const { control, formState, handleSubmit, getValues, setValue, setError } = form
  const loadWeight = useWatch({ control, name: 'loadWeightLb' })

  function swapPlaces() {
    const { origin, destination } = getValues()
    const options = { shouldValidate: true, shouldDirty: true }
    setValue('origin', destination, options)
    setValue('destination', origin, options)
  }

  /** Refill everything except the departure, which is usually in the past by now. */
  function fillFromRecent(trip: RecentTrip) {
    const options = { shouldValidate: true, shouldDirty: true }
    setValue('origin', trip.origin, options)
    setValue('destination', trip.destination, options)
    setValue('loadWeightLb', trip.loadWeightLb, options)
    setValue('checkpointIntervalMiles', trip.checkpointIntervalMiles, options)
  }

  async function submit(values: TripFormValues) {
    try {
      await onSubmit(toPlanRequest(values))
    } catch (error) {
      if (!(error instanceof ApiError)) return
      for (const [serverField, message] of Object.entries(error.fieldErrors)) {
        const field = SERVER_FIELD_MAP[serverField]
        if (field) setError(field, { message })
      }
    }
  }

  // The form stays mounted while collapsed, so editing restores every value.
  if (collapsed) {
    const { origin, destination, departure, loadWeightLb, checkpointIntervalMiles } = getValues()
    return (
      <Card size="sm">
        <CardContent className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="flex items-center gap-1.5 truncate font-semibold">
              {origin && shortPlace(origin.label)}
              <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              {destination && shortPlace(destination.label)}
            </p>
            {/* Each fact stays on one line; the list wraps between facts, never inside one. */}
            <p className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground *:whitespace-nowrap">
              <span>
                {formatFullDate(departure)}, {formatTime(departure)}
              </span>
              <span>· {formatNumber(loadWeightLb)} lb</span>
              <span>· every {checkpointIntervalMiles} mi</span>
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onExpand}>
            <Pencil aria-hidden /> Edit trip
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Route className="size-4 text-primary" aria-hidden /> Plan a trip
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={(event) => void handleSubmit(submit)(event)} noValidate>
          <FieldGroup className="gap-5">
            <div className="relative flex flex-col gap-3">
              <Controller
                control={control}
                name="origin"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="origin">Origin</FieldLabel>
                    <PlaceAutocomplete
                      id="origin"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      placeholder="Where does the trip start?"
                      invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="absolute -top-0.5 right-0 text-muted-foreground"
                onClick={swapPlaces}
                aria-label="Swap origin and destination"
              >
                <ArrowUpDown aria-hidden /> Swap
              </Button>
              <Controller
                control={control}
                name="destination"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="destination">Destination</FieldLabel>
                    <PlaceAutocomplete
                      id="destination"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      placeholder="Where is the load going?"
                      invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>

            <Controller
              control={control}
              name="departure"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="departure">Departure</FieldLabel>
                  <DepartureTimePicker
                    id="departure"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={control}
              name="loadWeightLb"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="loadWeightLb">Load weight</FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      id="loadWeightLb"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={500}
                      name={field.name}
                      ref={field.ref}
                      value={Number.isNaN(field.value) ? '' : field.value}
                      onChange={(event) => {
                        field.onChange(event.target.valueAsNumber)
                      }}
                      onBlur={field.onBlur}
                      aria-invalid={fieldState.invalid}
                      aria-describedby="loadWeightLb-hint"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>lb</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                  {fieldState.error ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : (
                    <FieldDescription id="loadWeightLb-hint">
                      {loadHint(loadWeight)}
                    </FieldDescription>
                  )}
                </Field>
              )}
            />

            <Controller
              control={control}
              name="checkpointIntervalMiles"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel id="interval-label">Weather checkpoint every</FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    spacing={0}
                    className="w-full"
                    aria-labelledby="interval-label"
                    value={String(field.value)}
                    onValueChange={(value) => {
                      if (value) field.onChange(Number(value))
                    }}
                  >
                    {CHECKPOINT_INTERVALS.map((interval) => (
                      <ToggleGroupItem key={interval} value={String(interval)} className="flex-1">
                        {interval} mi
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={formState.isSubmitting || !formState.isValid}
            >
              {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
              {formState.isSubmitting ? 'Analysing routes…' : 'Find safest route'}
            </Button>
          </FieldGroup>
        </form>
        <RecentTrips
          trips={recentTrips}
          onSelect={fillFromRecent}
          onRemove={onRemoveRecentTrip}
          onClear={onClearRecentTrips}
        />
      </CardContent>
    </Card>
  )
}
