import { Check, ChevronsUpDown, Loader2, MapPin } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { usePlaceSearch } from '@/hooks/usePlaceSearch'
import { PLACE_SEARCH_MIN_CHARS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { Place } from '@/types/api'

interface PlaceAutocompleteProps {
  id: string
  value: Place | null
  onChange: (place: Place) => void
  onBlur: () => void
  placeholder: string
  invalid?: boolean
}

function placeKey(place: Place): string {
  return `${place.label}|${place.lat}|${place.lon}`
}

export function PlaceAutocomplete({
  id,
  value,
  onChange,
  onBlur,
  placeholder,
  invalid = false,
}: PlaceAutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const { places, isSearching, isTooShort, error } = usePlaceSearch(query)

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen) onBlur()
  }

  function select(place: Place) {
    onChange(place)
    setQuery('')
    handleOpenChange(false)
  }

  function emptyMessage(): string {
    if (isTooShort) return `Type at least ${PLACE_SEARCH_MIN_CHARS} characters`
    if (error) return error.message
    if (isSearching) return 'Searching…'
    return 'No US places found'
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className="w-full justify-between font-normal"
        >
          <span
            className={cn('flex min-w-0 items-center gap-2', !value && 'text-muted-foreground')}
          >
            <MapPin className="text-muted-foreground" aria-hidden />
            <span className="truncate">{value?.label ?? placeholder}</span>
          </span>
          <ChevronsUpDown className="opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search US cities or addresses…"
          />
          <CommandList>
            {isSearching && places.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" aria-hidden /> Updating…
              </div>
            )}
            <CommandEmpty>{emptyMessage()}</CommandEmpty>
            {places.length > 0 && (
              <CommandGroup>
                {places.map((place) => (
                  <CommandItem
                    key={placeKey(place)}
                    value={placeKey(place)}
                    onSelect={() => {
                      select(place)
                    }}
                  >
                    <MapPin aria-hidden />
                    <span className="truncate">{place.label}</span>
                    {value && placeKey(value) === placeKey(place) && (
                      <Check className="ml-auto" aria-hidden />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
