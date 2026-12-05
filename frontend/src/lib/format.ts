import { format } from 'date-fns'

const milesFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const integerFormatter = new Intl.NumberFormat('en-US')

export function formatMiles(miles: number): string {
  return `${milesFormatter.format(miles)} mi`
}

export function formatNumber(value: number): string {
  return integerFormatter.format(value)
}

export function formatDuration(hours: number): string {
  const totalMinutes = Math.round(hours * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Short day + time, e.g. "Sat 2:30 PM", in the browser's time zone. */
export function formatDayTime(iso: string | Date): string {
  return format(iso, 'EEE h:mm a')
}

export function formatTime(date: Date): string {
  return format(date, 'h:mm a')
}

export function formatFullDate(date: Date): string {
  return format(date, 'EEE, MMM d')
}

export function formatValue(value: number | null, unit: string, digits: number): string {
  return value === null ? '—' : `${value.toFixed(digits)} ${unit}`
}

/** "Dallas, Texas, United States" → "Dallas". */
export function shortPlace(label: string): string {
  return label.split(',')[0] ?? label
}
