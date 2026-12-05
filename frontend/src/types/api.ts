/** Mirrors of the backend's JSON shapes (see backend/trips/serializers.py). */

export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'

export type CheckpointInterval = 10 | 25 | 50

export interface Place {
  label: string
  lat: number
  lon: number
}

export interface TripPlanRequest {
  origin: Place
  destination: Place
  departure_time: string
  load_weight_lb: number
  checkpoint_interval_miles: CheckpointInterval
}

export interface Checkpoint {
  index: number
  lat: number
  lon: number
  mile_marker: number
  segment_miles: number
  eta: string
  forecast_available: boolean
  wind_mph: number | null
  gust_mph: number | null
  rain_in_hr: number | null
  snow_in_hr: number | null
  risk_level: RiskLevel | null
  risk_value: number | null
  reasons: string[]
}

export type MilesByLevel = Record<RiskLevel | 'unknown', number>

export interface RouteMetrics {
  distance_miles: number
  duration_hours: number
  arrival_time: string
  miles_by_level: MilesByLevel
  average_risk: number | null
  max_risk: RiskLevel | null
  has_no_travel: boolean
}

export type LonLat = [number, number]

export interface PlannedRoute {
  id: string
  name: string
  geometry: { type: 'LineString'; coordinates: LonLat[] }
  metrics: RouteMetrics
  recommended: boolean
  checkpoints: Checkpoint[]
}

export interface TripPlan {
  routes: PlannedRoute[]
  recommendation_reason: string
  all_routes_unsafe: boolean
  notice: string | null
  warnings: string[]
}

export interface HeatmapRequest {
  departure_time: string
  load_weight_lb: number
  routes: LonLat[][]
}

/** Parallel arrays: values[metric][pointIndex][hour]. Null where no forecast exists. */
export interface Heatmap {
  times: string[]
  points: [lat: number, lon: number][]
  wind: (number | null)[][]
  rain: (number | null)[][]
  snow: (number | null)[][]
  risk: (number | null)[][]
}
