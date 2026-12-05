import { addDays, format, startOfDay } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { MAX_DEPARTURE_AHEAD_DAYS } from '@/lib/constants'
import { formatFullDate } from '@/lib/format'

interface DepartureTimePickerProps {
  id: string
  value: Date
  onChange: (date: Date) => void
  onBlur: () => void
  invalid?: boolean
}

/** Date (calendar popover) + time input, combined into one local Date. */
export function DepartureTimePicker({
  id,
  value,
  onChange,
  onBlur,
  invalid = false,
}: DepartureTimePickerProps) {
  const [open, setOpen] = useState(false)
  const today = startOfDay(new Date())

  function changeDate(day: Date | undefined) {
    if (!day) return
    const next = new Date(day)
    next.setHours(value.getHours(), value.getMinutes(), 0, 0)
    onChange(next)
    setOpen(false)
  }

  function changeTime(time: string) {
    const [hours, minutes] = time.split(':').map(Number)
    if (hours === undefined || minutes === undefined || Number.isNaN(hours + minutes)) return
    const next = new Date(value)
    next.setHours(hours, minutes, 0, 0)
    onChange(next)
  }

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={invalid}
            aria-label={`Departure date, ${formatFullDate(value)}`}
            className="flex-1 justify-start font-normal"
          >
            <CalendarIcon className="text-muted-foreground" aria-hidden />
            {formatFullDate(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={value}
            onSelect={changeDate}
            defaultMonth={value}
            disabled={[{ before: today }, { after: addDays(today, MAX_DEPARTURE_AHEAD_DAYS) }]}
          />
        </PopoverContent>
      </Popover>
      <Input
        type="time"
        aria-label="Departure time"
        aria-invalid={invalid}
        className="w-36 shrink-0"
        value={format(value, 'HH:mm')}
        onChange={(event) => {
          changeTime(event.target.value)
        }}
        onBlur={onBlur}
      />
    </div>
  )
}
