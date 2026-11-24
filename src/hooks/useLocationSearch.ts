import { useEffect, useState } from 'react'
import { browserApiRequest } from '../services/browser-api'

export interface LocationSuggestion {
  id: string
  label: string
  latitude: number
  longitude: number
}

/** Fallback suggestions for offline/demo if the backend API cannot be reached */
const FALLBACK_SUGGESTIONS: readonly LocationSuggestion[] = [
  { id: 'mock-1', label: 'Model Town, Bahawalpur, Punjab, Pakistan', latitude: 29.3956, longitude: 71.6836 },
  { id: 'mock-2', label: 'Satellite Town, Bahawalpur, Punjab, Pakistan', latitude: 29.3744, longitude: 71.6911 },
  { id: 'mock-3', label: 'Bahawalpur Cantt, Bahawalpur, Punjab, Pakistan', latitude: 29.3832, longitude: 71.6520 },
  { id: 'mock-4', label: 'Civil Lines, Bahawalpur, Punjab, Pakistan', latitude: 29.3990, longitude: 71.6782 },
  { id: 'mock-5', label: 'Hasilpur, Bahawalpur District, Punjab, Pakistan', latitude: 29.6974, longitude: 72.5542 },
  { id: 'mock-6', label: 'Fort Abbas, Bahawalpur Division, Punjab, Pakistan', latitude: 29.1930, longitude: 72.8520 },
  { id: 'mock-7', label: 'Ahmedpur East, Bahawalpur, Punjab, Pakistan', latitude: 29.1455, longitude: 71.2609 },
  { id: 'mock-8', label: 'Yazman, Bahawalpur, Punjab, Pakistan', latitude: 28.9201, longitude: 71.7441 },
  { id: 'mock-9', label: 'Dera Nawab Sahib, Bahawalpur, Punjab, Pakistan', latitude: 29.0012, longitude: 70.6604 },
  { id: 'mock-10', label: 'Lahore, Punjab, Pakistan', latitude: 31.5204, longitude: 74.3587 },
  { id: 'mock-11', label: 'Karachi, Sindh, Pakistan', latitude: 24.8607, longitude: 67.0011 },
  { id: 'mock-12', label: 'Islamabad, Islamabad Capital Territory, Pakistan', latitude: 33.6844, longitude: 73.0479 },
  { id: 'mock-13', label: 'Multan, Punjab, Pakistan', latitude: 30.1575, longitude: 71.5249 },
]

function isLocationSuggestion(value: unknown): value is LocationSuggestion {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v['id'] === 'string' &&
    typeof v['label'] === 'string' &&
    typeof v['latitude'] === 'number' &&
    typeof v['longitude'] === 'number'
  )
}

function parseSuggestions(value: unknown): LocationSuggestion[] {
  if (typeof value !== 'object' || value === null) return []
  const v = value as Record<string, unknown>
  if (!Array.isArray(v['results'])) return []
  return (v['results'] as unknown[]).filter(isLocationSuggestion)
}

/**
 * Debounced location autocomplete hook.
 * Queries the real LocationIQ backend proxy first.
 * If the backend is unreachable (offline), falls back to local Pakistani suggestions.
 *
 * @param query Current text value from the input field
 * @param debounceMs Milliseconds to wait after last keystroke before firing (default 250ms)
 */
export function useLocationSearch(query: string, debounceMs = 250) {
  const trimmed = query.trim()
  const [fetchedSuggestions, setFetchedSuggestions] = useState<readonly LocationSuggestion[]>([])
  const [isFetching, setIsFetching] = useState(false)

  useEffect(() => {
    // Only query when at least 2 characters are entered
    if (trimmed.length < 2) return

    let cancelled = false

    const timer = setTimeout(() => {
      if (cancelled) return
      setIsFetching(true)

      browserApiRequest(`/location/search?q=${encodeURIComponent(trimmed)}`)
        .then((data) => {
          if (!cancelled) {
            setFetchedSuggestions(parseSuggestions(data))
          }
        })
        .catch(() => {
          // If backend proxy fails or is offline, fallback gracefully to local Pakistani dataset
          if (!cancelled) {
            const lower = trimmed.toLowerCase()
            const fallbackMatches = FALLBACK_SUGGESTIONS.filter((s) =>
              s.label.toLowerCase().includes(lower),
            )
            setFetchedSuggestions(fallbackMatches)
          }
        })
        .finally(() => {
          if (!cancelled) setIsFetching(false)
        })
    }, debounceMs)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmed, debounceMs])

  const isActive = trimmed.length >= 2
  const suggestions = isActive ? fetchedSuggestions : ([] as readonly LocationSuggestion[])
  const isLoading = isActive && isFetching

  return { suggestions, isLoading }
}
