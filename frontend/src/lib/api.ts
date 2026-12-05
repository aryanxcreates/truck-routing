import { API_BASE_URL } from '@/lib/config'
import type { Heatmap, HeatmapRequest, Place, TripPlan, TripPlanRequest } from '@/types/api'

const GENERIC_ERROR = 'Something went wrong. Please try again.'

/** A failed API call. `fieldErrors` holds the first message per field of a 400 response. */
export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function firstMessage(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return firstMessage(value[0])
  if (value && typeof value === 'object') return firstMessage(Object.values(value)[0])
  return undefined
}

function toApiError(status: number, body: unknown): ApiError {
  if (body && typeof body === 'object') {
    if ('detail' in body && typeof body.detail === 'string')
      return new ApiError(body.detail, status)
    const fieldErrors: Record<string, string> = {}
    for (const [field, value] of Object.entries(body)) {
      const message = firstMessage(value)
      if (message) fieldErrors[field] = message
    }
    const summary = Object.values(fieldErrors)[0] ?? GENERIC_ERROR
    return new ApiError(summary, status, fieldErrors)
  }
  return new ApiError(GENERIC_ERROR, status)
}

async function request<T>(path: string, init?: Omit<RequestInit, 'headers'>): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) throw toApiError(response.status, body)
  return body as T
}

export const api = {
  searchPlaces: (query: string, signal?: AbortSignal) =>
    request<Place[]>(`/places/?${new URLSearchParams({ q: query }).toString()}`, { signal }),
  planTrip: (body: TripPlanRequest) =>
    request<TripPlan>('/trips/plan/', { method: 'POST', body: JSON.stringify(body) }),
  heatmap: (body: HeatmapRequest, signal?: AbortSignal) =>
    request<Heatmap>('/trips/heatmap/', { method: 'POST', body: JSON.stringify(body), signal }),
}
