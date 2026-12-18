/**
 * Direct client-side Open-Meteo API wrapper (100% static — no backend needed).
 *
 * Open-Meteo is free for non-commercial use, requires no API key, and supports
 * browser CORS out of the box:
 *   - Geocoding:   https://geocoding-api.open-meteo.com/v1/search
 *   - Forecast:    https://api.open-meteo.com/v1/forecast
 *   - Air Quality: https://air-quality-api.open-meteo.com/v1/air-quality
 *   - Archive:     https://archive-api.open-meteo.com/v1/archive
 */

import { ARCHIVE_FIELDS, archiveDateRange, buildFacts } from './insights'
import { describeWeatherCode } from './weatherCodes'

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive'
const REVERSE_GEOCODE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client'

const CURRENT_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'dew_point_2m',
  'is_day',
  'precipitation',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'surface_pressure',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
]

const HOURLY_FIELDS = [
  'temperature_2m',
  'apparent_temperature',
  'dew_point_2m',
  'precipitation_probability',
  'precipitation',
  'relative_humidity_2m',
  'surface_pressure',
  'cloud_cover',
  'wind_speed_10m',
  'wind_gusts_10m',
  'uv_index',
  'visibility',
  'weather_code',
  'is_day',
]

const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'sunrise',
  'sunset',
  'daylight_duration',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'uv_index_max',
]

const AIR_QUALITY_FIELDS = [
  'us_aqi',
  'european_aqi',
  'pm2_5',
  'pm10',
  'ozone',
  'nitrogen_dioxide',
  'sulphur_dioxide',
  'carbon_monoxide',
  'uv_index',
]

/** Static build talks directly to Open-Meteo (no sleeping backend). */
export const usesRemoteBackend = false

/** An error with a `kind` the UI can branch on for friendlier messaging. */
export class ApiError extends Error {
  constructor(message, kind = 'unknown', status = 0) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind // 'notFound' | 'network' | 'server' | 'badRequest' | 'unknown'
    this.status = status
  }
}

class TTLCache {
  constructor(ttlMs, maxEntries = 256) {
    this.ttlMs = ttlMs
    this.maxEntries = maxEntries
    this._map = new Map()
  }

  get(key) {
    const entry = this._map.get(key)
    if (!entry) return null
    if (entry.expiresAt < Date.now()) {
      this._map.delete(key)
      return null
    }
    return entry.value
  }

  set(key, value) {
    if (this._map.size >= this.maxEntries) {
      const oldestKey = this._map.keys().next().value
      if (oldestKey !== undefined) this._map.delete(oldestKey)
    }
    this._map.set(key, { expiresAt: Date.now() + this.ttlMs, value })
  }
}

const forecastCache = new TTLCache(10 * 60 * 1000) // 10 minutes
const aqiCache = new TTLCache(15 * 60 * 1000) // 15 minutes
const geocodeCache = new TTLCache(24 * 60 * 60 * 1000) // 24 hours
const archiveCache = new TTLCache(24 * 60 * 60 * 1000, 64) // 24 hours

function buildUrl(base, params) {
  const url = new URL(base)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

async function fetchJson(base, params, { signal } = {}) {
  let response
  try {
    response = await fetch(buildUrl(base, params), {
      signal,
      headers: { Accept: 'application/json' },
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new ApiError(
      "Couldn't reach the weather provider. Check your internet connection and try again.",
      'network',
    )
  }

  if (!response.ok) {
    let reason = ''
    try {
      const body = await response.json()
      reason = typeof body?.reason === 'string' ? body.reason : ''
    } catch {
      /* ignore non-JSON error body */
    }
    throw new ApiError(
      reason || 'The weather provider is having trouble. Please try again shortly.',
      response.status === 400 ? 'badRequest' : 'server',
      response.status,
    )
  }

  return response.json()
}

function joinLabel(...parts) {
  const seen = []
  for (const part of parts) {
    if (part && !seen.includes(part)) seen.push(part)
  }
  return seen.join(', ')
}

function toLocation(item) {
  return {
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone || 'auto',
    country: item.country ?? null,
    country_code: item.country_code ?? null,
    admin1: item.admin1 ?? null,
    population: item.population ?? null,
    label: joinLabel(item.name, item.admin1, item.country),
  }
}

function at(arr, index) {
  if (!arr || index >= arr.length) return null
  return arr[index] ?? null
}

function hourlyStartIndex(times, currentTime) {
  if (!currentTime || typeof currentTime !== 'string' || currentTime.length < 13) return 0
  const currentHour = `${currentTime.slice(0, 13)}:00`
  const index = times.findIndex((stamp) => typeof stamp === 'string' && stamp >= currentHour)
  return index >= 0 ? index : 0
}

function buildWeatherResponse(location, payload, hourlyHours = 48) {
  const currentRaw = payload?.current ?? {}
  const dailyRaw = payload?.daily ?? {}
  const hourlyRaw = payload?.hourly ?? {}

  const resolvedLocation = {
    ...location,
    timezone: payload?.timezone || location.timezone || 'auto',
  }

  const dailyTimes = dailyRaw.time ?? []
  const daily = dailyTimes.map((date, i) => {
    const code = at(dailyRaw.weather_code, i)
    const info = describeWeatherCode(code)
    return {
      date,
      temp_max: at(dailyRaw.temperature_2m_max, i),
      temp_min: at(dailyRaw.temperature_2m_min, i),
      apparent_temp_max: at(dailyRaw.apparent_temperature_max, i),
      apparent_temp_min: at(dailyRaw.apparent_temperature_min, i),
      weather_code: code,
      description: info.description,
      group: info.group,
      precipitation_sum: at(dailyRaw.precipitation_sum, i),
      precipitation_probability: at(dailyRaw.precipitation_probability_max, i),
      wind_speed_max: at(dailyRaw.wind_speed_10m_max, i),
      wind_gusts_max: at(dailyRaw.wind_gusts_10m_max, i),
      uv_index_max: at(dailyRaw.uv_index_max, i),
      sunrise: at(dailyRaw.sunrise, i),
      sunset: at(dailyRaw.sunset, i),
      daylight_duration: at(dailyRaw.daylight_duration, i),
    }
  })

  const hourlyTimes = hourlyRaw.time ?? []
  const start = hourlyStartIndex(hourlyTimes, currentRaw.time)
  const end = Math.min(start + hourlyHours, hourlyTimes.length)
  const hourly = []
  for (let i = start; i < end; i += 1) {
    const code = at(hourlyRaw.weather_code, i)
    const info = describeWeatherCode(code)
    hourly.push({
      time: hourlyTimes[i],
      temperature: at(hourlyRaw.temperature_2m, i),
      apparent_temperature: at(hourlyRaw.apparent_temperature, i),
      dew_point: at(hourlyRaw.dew_point_2m, i),
      precipitation_probability: at(hourlyRaw.precipitation_probability, i),
      precipitation: at(hourlyRaw.precipitation, i),
      humidity: at(hourlyRaw.relative_humidity_2m, i),
      pressure: at(hourlyRaw.surface_pressure, i),
      cloud_cover: at(hourlyRaw.cloud_cover, i),
      wind_speed: at(hourlyRaw.wind_speed_10m, i),
      wind_gusts: at(hourlyRaw.wind_gusts_10m, i),
      uv_index: at(hourlyRaw.uv_index, i),
      visibility: at(hourlyRaw.visibility, i),
      weather_code: code,
      description: info.description,
      group: info.group,
      is_day: Boolean(at(hourlyRaw.is_day, i)),
    })
  }

  const currentCode = currentRaw.weather_code ?? null
  const currentInfo = describeWeatherCode(currentCode)
  const today = daily[0] ?? null
  const current = {
    time: currentRaw.time || '',
    temperature: currentRaw.temperature_2m ?? null,
    apparent_temperature: currentRaw.apparent_temperature ?? null,
    dew_point: currentRaw.dew_point_2m ?? at(hourlyRaw.dew_point_2m, start),
    humidity: currentRaw.relative_humidity_2m ?? null,
    pressure: currentRaw.pressure_msl ?? currentRaw.surface_pressure ?? null,
    wind_speed: currentRaw.wind_speed_10m ?? null,
    wind_direction: currentRaw.wind_direction_10m ?? null,
    wind_gusts: currentRaw.wind_gusts_10m ?? null,
    precipitation: currentRaw.precipitation ?? null,
    cloud_cover: currentRaw.cloud_cover ?? null,
    visibility: at(hourlyRaw.visibility, start),
    uv_index_now: at(hourlyRaw.uv_index, start),
    is_day: currentRaw.is_day === undefined || currentRaw.is_day === null ? true : Boolean(currentRaw.is_day),
    weather_code: currentCode,
    description: currentInfo.description,
    group: currentInfo.group,
    sunrise: today?.sunrise ?? null,
    sunset: today?.sunset ?? null,
    uv_index_max: today?.uv_index_max ?? null,
    temp_max: today?.temp_max ?? null,
    temp_min: today?.temp_min ?? null,
    daylight_duration: today?.daylight_duration ?? null,
  }

  return { location: resolvedLocation, current, daily, hourly }
}

async function fetchForecast(location, { hours = 48, signal } = {}) {
  const key = `fc:${Number(location.latitude).toFixed(4)},${Number(location.longitude).toFixed(4)}`
  let payload = forecastCache.get(key)
  if (!payload) {
    payload = await fetchJson(
      FORECAST_URL,
      {
        latitude: location.latitude,
        longitude: location.longitude,
        current: CURRENT_FIELDS.join(','),
        hourly: HOURLY_FIELDS.join(','),
        daily: DAILY_FIELDS.join(','),
        timezone: 'auto',
        forecast_days: 7,
      },
      { signal },
    )
    forecastCache.set(key, payload)
  }
  return buildWeatherResponse(location, payload, hours)
}

async function reverseGeocode(latitude, longitude, { signal } = {}) {
  const key = `rev:${Number(latitude).toFixed(3)},${Number(longitude).toFixed(3)}`
  const cached = geocodeCache.get(key)
  if (cached) return cached

  try {
    const payload = await fetchJson(
      REVERSE_GEOCODE_URL,
      { latitude, longitude, localityLanguage: 'en' },
      { signal },
    )
    const name = payload.city || payload.locality || payload.principalSubdivision
    if (!name) return null
    const location = {
      name,
      latitude,
      longitude,
      timezone: 'auto',
      country: payload.countryName || null,
      country_code: payload.countryCode || null,
      admin1: payload.principalSubdivision || null,
      population: null,
      label: joinLabel(name, payload.principalSubdivision, payload.countryName),
    }
    geocodeCache.set(key, location)
    return location
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    return null
  }
}

/** Autocomplete: city name -> candidate locations. */
export async function geocode(query, { count = 5, signal } = {}) {
  const trimmed = (query || '').trim()
  if (!trimmed) {
    throw new ApiError('Please enter a city name', 'badRequest', 422)
  }

  const key = `geo:${trimmed.toLowerCase()}:${count}`
  const cached = geocodeCache.get(key)
  if (cached) return { results: cached }

  const payload = await fetchJson(
    GEOCODING_URL,
    { name: trimmed, count, language: 'en', format: 'json' },
    { signal },
  )
  const results = (payload.results ?? []).map(toLocation)
  if (!results.length) {
    throw new ApiError(`No city found matching "${trimmed}"`, 'notFound', 404)
  }

  geocodeCache.set(key, results)
  return { results }
}

/** Full forecast for a city name (picks the best geocoding match). */
export async function fetchWeatherByCity(city, { signal } = {}) {
  const { results } = await geocode(city, { count: 1, signal })
  return fetchForecast(results[0], { signal })
}

/** Full forecast for explicit coordinates. */
export async function fetchWeatherByCoords(lat, lon, { place, signal } = {}) {
  let location = null
  if (place?.name) {
    location = {
      name: place.name,
      latitude: lat,
      longitude: lon,
      timezone: 'auto',
      admin1: place.admin1 ?? null,
      country: place.country ?? null,
      country_code: place.country_code ?? null,
      population: null,
      label: place.label || joinLabel(place.name, place.admin1, place.country),
    }
  } else if (place?.label) {
    location = {
      name: place.label,
      latitude: lat,
      longitude: lon,
      timezone: 'auto',
      admin1: null,
      country: null,
      country_code: null,
      population: null,
      label: place.label,
    }
  } else {
    location = await reverseGeocode(lat, lon, { signal })
  }

  if (!location) {
    const fallback = `${Number(lat).toFixed(2)}°, ${Number(lon).toFixed(2)}°`
    location = {
      name: fallback,
      latitude: lat,
      longitude: lon,
      timezone: 'auto',
      admin1: null,
      country: null,
      country_code: null,
      population: null,
      label: fallback,
    }
  }

  return fetchForecast(location, { signal })
}

/** Live Air Quality metrics (US AQI, EU AQI, PM2.5, PM10, O3, NO2, SO2, CO). Fails soft. */
export async function fetchAirQuality(lat, lon, { signal } = {}) {
  try {
    const key = `aqi:${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`
    let payload = aqiCache.get(key)
    if (!payload) {
      payload = await fetchJson(
        AIR_QUALITY_URL,
        {
          latitude: lat,
          longitude: lon,
          current: AIR_QUALITY_FIELDS.join(','),
          timezone: 'auto',
        },
        { signal },
      )
      aqiCache.set(key, payload)
    }
    const c = payload?.current
    if (!c) return null
    return {
      us_aqi: c.us_aqi ?? null,
      european_aqi: c.european_aqi ?? null,
      pm2_5: c.pm2_5 ?? null,
      pm10: c.pm10 ?? null,
      ozone: c.ozone ?? null,
      no2: c.nitrogen_dioxide ?? null,
      so2: c.sulphur_dioxide ?? null,
      co: c.carbon_monoxide ?? null,
      uv_index: c.uv_index ?? null,
    }
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    return null
  }
}

/**
 * Climate context (year-on-year comparisons, season, seasonal normals).
 * Deliberately fails soft so an archive outage simply hides the card.
 */
export async function fetchInsights(lat, lon, { tmax, signal } = {}) {
  try {
    const { startDate, endDate } = archiveDateRange()
    const key = `arch:${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}:${startDate}:${endDate}`
    let payload = archiveCache.get(key)
    if (!payload) {
      payload = await fetchJson(
        ARCHIVE_URL,
        {
          latitude: lat,
          longitude: lon,
          start_date: startDate,
          end_date: endDate,
          daily: ARCHIVE_FIELDS.join(','),
          timezone: 'auto',
        },
        { signal },
      )
      archiveCache.set(key, payload)
    }
    return { facts: buildFacts(payload, tmax) }
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    return { facts: [] }
  }
}
