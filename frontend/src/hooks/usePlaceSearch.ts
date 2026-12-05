import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { api } from '@/lib/api'
import {
  PLACE_SEARCH_DEBOUNCE_MS,
  PLACE_SEARCH_MIN_CHARS,
  PLACE_SEARCH_STALE_MS,
} from '@/lib/constants'

/** Debounced place suggestions; requests are cancelled when the query changes. */
export function usePlaceSearch(query: string) {
  const debounced = useDebouncedValue(query.trim(), PLACE_SEARCH_DEBOUNCE_MS)
  const enabled = debounced.length >= PLACE_SEARCH_MIN_CHARS

  const result = useQuery({
    queryKey: ['places', debounced.toLowerCase()],
    queryFn: ({ signal }) => api.searchPlaces(debounced, signal),
    enabled,
    staleTime: PLACE_SEARCH_STALE_MS,
    placeholderData: keepPreviousData,
  })

  return {
    places: enabled ? (result.data ?? []) : [],
    isSearching: enabled && result.isFetching,
    isTooShort: query.trim().length < PLACE_SEARCH_MIN_CHARS,
    error: result.error,
  }
}
