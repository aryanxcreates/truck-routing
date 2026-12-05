import type { CheckpointInterval } from '@/types/api'

export const CHECKPOINT_INTERVALS: readonly CheckpointInterval[] = [10, 25, 50]
export const DEFAULT_CHECKPOINT_INTERVAL: CheckpointInterval = 25

export const MIN_LOAD_LB = 1
export const MAX_LOAD_LB = 80_000
export const DEFAULT_LOAD_LB = 35_000
/** Load thresholds from the wind load rules, shown as a hint under the input. */
export const HEAVY_LOAD_LB = 30_000
export const VERY_HEAVY_LOAD_LB = 40_000

export const DEPARTURE_STEP_MINUTES = 15
export const MAX_DEPARTURE_PAST_MINUTES = 15
export const MAX_DEPARTURE_AHEAD_DAYS = 7

export const PLACE_SEARCH_MIN_CHARS = 3
export const PLACE_SEARCH_DEBOUNCE_MS = 300
export const PLACE_SEARCH_STALE_MS = 5 * 60 * 1000

export const HEATMAP_MAX_HOUR = 48
export const HEATMAP_PLAY_INTERVAL_MS = 250

export const MS_PER_MINUTE = 60_000
export const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE
