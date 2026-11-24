import type { RequestHandler } from 'express'
import { env } from '../config/env.js'
import { AppError } from '../errors/app-error.js'
import { logger } from '../utils/logger.js'
import { sendSuccess } from '../utils/api-response.js'

export interface LocationSuggestion {
  id: string
  label: string
  latitude: number
  longitude: number
}

interface LocationIQResult {
  place_id: string | number
  display_name: string
  display_place?: string
  display_address?: string
  lat: string
  lon: string
}

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
}

const LOCATIONIQ_BASE = 'https://api.locationiq.com/v1/autocomplete'
const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search'
const USER_AGENT = 'DispatchIQ/1.0 (FYP project — contact via university)'
const FETCH_TIMEOUT_MS = 5_000

async function searchWithLocationIQ(apiKey: string, query: string, signal: AbortSignal): Promise<LocationSuggestion[]> {
  const url = new URL(LOCATIONIQ_BASE)
  url.searchParams.set('key', apiKey)
  url.searchParams.set('q', query)
  url.searchParams.set('limit', '5')
  url.searchParams.set('countrycodes', 'pk')
  url.searchParams.set('format', 'json')

  const upstream = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal,
  })

  // LocationIQ returns 404 when no results match the search query
  if (upstream.status === 404) {
    return []
  }

  if (!upstream.ok) {
    throw new Error(`LocationIQ returned HTTP ${upstream.status}`)
  }

  const raw: unknown = await upstream.json()
  const results: LocationSuggestion[] = []

  if (Array.isArray(raw)) {
    for (const item of raw as LocationIQResult[]) {
      const lat = parseFloat(item.lat)
      const lon = parseFloat(item.lon)
      if (!item.display_name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
      results.push({
        id: String(item.place_id),
        label: item.display_name,
        latitude: lat,
        longitude: lon,
      })
    }
  }

  return results
}

async function searchWithNominatim(query: string, signal: AbortSignal): Promise<LocationSuggestion[]> {
  const url = new URL(NOMINATIM_BASE)
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '5')
  url.searchParams.set('countrycodes', 'pk')
  url.searchParams.set('addressdetails', '0')

  const upstream = await fetch(url.toString(), {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal,
  })

  if (!upstream.ok) {
    throw new Error(`Nominatim returned HTTP ${upstream.status}`)
  }

  const raw: unknown = await upstream.json()
  const results: LocationSuggestion[] = []

  if (Array.isArray(raw)) {
    for (const item of raw as NominatimResult[]) {
      const lat = parseFloat(item.lat)
      const lon = parseFloat(item.lon)
      if (!item.display_name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
      results.push({
        id: String(item.place_id),
        label: item.display_name,
        latitude: lat,
        longitude: lon,
      })
    }
  }

  return results
}

export const searchLocations: RequestHandler = async (request, response) => {
  const rawQuery = typeof request.query['q'] === 'string' ? request.query['q'].trim() : ''

  if (rawQuery.length < 3) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Query parameter "q" must be at least 3 characters.',
      statusCode: 400,
    })
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    let results: LocationSuggestion[] = []

    if (env.LOCATIONIQ_API_KEY) {
      try {
        results = await searchWithLocationIQ(env.LOCATIONIQ_API_KEY, rawQuery, controller.signal)
      } catch (locationIqError) {
        logger.warn('LocationIQ search failed, attempting Nominatim fallback', {
          error: locationIqError instanceof Error ? locationIqError.message : String(locationIqError),
          query: rawQuery,
        })
        results = await searchWithNominatim(rawQuery, controller.signal)
      }
    } else {
      results = await searchWithNominatim(rawQuery, controller.signal)
    }

    sendSuccess(request, response, { results })
  } catch (fetchError: unknown) {
    const isAbort = fetchError instanceof Error && fetchError.name === 'AbortError'
    logger.warn('Location search upstream request failed', { isAbort, query: rawQuery })
    throw new AppError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: isAbort
        ? 'Location search timed out. Please try again.'
        : 'Location search service is temporarily unavailable.',
      statusCode: 502,
    })
  } finally {
    clearTimeout(timeout)
  }
}
