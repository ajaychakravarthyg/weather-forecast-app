import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  ApiError,
  fetchAirQuality,
  fetchInsights,
  fetchWeatherByCity,
  fetchWeatherByCoords,
} from './api'
import AirQuality from './components/AirQuality'
import AtmosphereTelemetry from './components/AtmosphereTelemetry'
import CurrentWeather from './components/CurrentWeather'
import DailyForecast from './components/DailyForecast'
import ErrorMessage from './components/ErrorMessage'
import HourlyForecast from './components/HourlyForecast'
import Icon from './components/Icon'
import Insights from './components/Insights'
import SearchBar from './components/SearchBar'
import SearchHistory from './components/SearchHistory'
import SkyPhoto from './components/SkyPhoto'
import Spinner from './components/Spinner'
import TempChart from './components/TempChart'
import UnitToggle from './components/UnitToggle'
import WeatherBackground from './components/WeatherBackground'
import WeatherIcon from './components/WeatherIcon'
import useNow from './hooks/useNow'
import { moonPhase } from './utils/celestial'
import * as storage from './utils/storage'
import { METRIC } from './utils/units'
import { formatAge } from './utils/weather'

const DEFAULT_CITY = 'London'
const HISTORY_LIMIT = 6
const AUTO_REFRESH_MS = 10 * 60 * 1000
const STALE_AFTER_MS = 2 * 60 * 1000
const STALE_WARN_MS = 15 * 60 * 1000

const QUICK_CITIES = [
  { name: 'Chennai', admin1: 'Tamil Nadu', country: 'India', country_code: 'IN', latitude: 13.0827, longitude: 80.2707, label: 'Chennai, Tamil Nadu, India' },
  { name: 'Bengaluru', admin1: 'Karnataka', country: 'India', country_code: 'IN', latitude: 12.9716, longitude: 77.5946, label: 'Bengaluru, Karnataka, India' },
  { name: 'London', admin1: 'England', country: 'United Kingdom', country_code: 'GB', latitude: 51.5072, longitude: -0.1276, label: 'London, England, United Kingdom' },
  { name: 'Tokyo', admin1: 'Tokyo', country: 'Japan', country_code: 'JP', latitude: 35.6762, longitude: 139.6503, label: 'Tokyo, Japan' },
  { name: 'New York', admin1: 'New York', country: 'United States', country_code: 'US', latitude: 40.7128, longitude: -74.006, label: 'New York, United States' },
  { name: 'Reykjavik', admin1: 'Capital Region', country: 'Iceland', country_code: 'IS', latitude: 64.1466, longitude: -21.9426, label: 'Reykjavik, Iceland' },
]

const SECTION_LINKS = [
  { id: 'section-overview', label: 'Overview' },
  { id: 'section-telemetry', label: 'Sun & Wind' },
  { id: 'section-aqi', label: 'Air Quality' },
  { id: 'section-chart', label: 'Trends' },
  { id: 'section-hourly', label: '48h Hourly' },
  { id: 'section-daily', label: '7-Day' },
  { id: 'section-insights', label: 'Climate' },
]

const locationKey = (lat, lon) => `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`

export default function App() {
  const [system, setSystem] = useState(() => storage.loadUnits() ?? METRIC)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [geolocating, setGeolocating] = useState(false)
  const [error, setError] = useState(null)
  const [history, setHistory] = useState(() => storage.loadHistory())
  const [fetchedAt, setFetchedAt] = useState(null)
  const [facts, setFacts] = useState([])
  const [factsLoading, setFactsLoading] = useState(false)
  const [aqi, setAqi] = useState(null)
  const [aqiLoading, setAqiLoading] = useState(false)
  const [hasSkyPhoto, setHasSkyPhoto] = useState(false)
  const [scrollPct, setScrollPct] = useState(0)
  const [activeSection, setActiveSection] = useState('section-overview')

  const now = useNow(1000)

  const requestRef = useRef(null)
  const lastRequestRef = useRef(null)
  const fetchedAtRef = useRef(null)

  const runRequest = useCallback(async (fetcher, descriptor) => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    lastRequestRef.current = descriptor

    setLoading(true)
    setError(null)

    try {
      const result = await fetcher(controller.signal)
      if (controller.signal.aborted) return

      setData(result)
      fetchedAtRef.current = Date.now()
      setFetchedAt(fetchedAtRef.current)

      const { location } = result
      storage.saveLastLocation(location, descriptor?.type === 'geo' ? 'geo' : 'search')

      setHistory((previous) => {
        const entry = {
          key: locationKey(location.latitude, location.longitude),
          name: location.name,
          label: location.label,
          admin1: location.admin1,
          country: location.country,
          country_code: location.country_code,
          latitude: location.latitude,
          longitude: location.longitude,
        }
        const next = [entry, ...previous.filter((item) => item.key !== entry.key)].slice(0, HISTORY_LIMIT)
        storage.saveHistory(next)
        return next
      })
    } catch (caught) {
      if (caught?.name === 'AbortError' || controller.signal.aborted) return
      const kind = caught instanceof ApiError ? caught.kind : 'unknown'
      setError({ kind, message: caught?.message ?? 'Unexpected error.' })
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [])

  const searchCity = useCallback(
    (city) => runRequest((signal) => fetchWeatherByCity(city, { signal }), { type: 'city', city }),
    [runRequest],
  )

  const selectLocation = useCallback(
    (location) =>
      runRequest(
        (signal) => fetchWeatherByCoords(location.latitude, location.longitude, { place: location, signal }),
        { type: 'coords', location },
      ),
    [runRequest],
  )

  const useMyLocation = useCallback(
    ({ quiet = false } = {}) => {
      if (!navigator.geolocation) {
        if (quiet) searchCity(DEFAULT_CITY)
        else
          setError({
            kind: 'geolocation',
            message: "This browser doesn't support geolocation. Try searching for a city instead.",
          })
        return
      }

      setGeolocating(true)
      if (!quiet) setError(null)

      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setGeolocating(false)
          runRequest((signal) => fetchWeatherByCoords(coords.latitude, coords.longitude, { signal }), {
            type: 'geo',
            latitude: coords.latitude,
            longitude: coords.longitude,
          })
        },
        (geoError) => {
          setGeolocating(false)
          if (quiet) {
            searchCity(DEFAULT_CITY)
            return
          }
          const messages = {
            1: 'Location permission was denied. You can enable it in your browser settings, or just search for a city.',
            2: "Your location isn't available right now. Try searching for a city instead.",
            3: 'Finding your location took too long. Please try again.',
          }
          setError({
            kind: 'geolocation',
            message: messages[geoError.code] ?? 'Could not determine your location.',
          })
        },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60 * 1000 },
      )
    },
    [runRequest, searchCity],
  )

  const refresh = useCallback(() => {
    const last = lastRequestRef.current
    if (!last) {
      searchCity(DEFAULT_CITY)
      return
    }
    if (last.type === 'city') searchCity(last.city)
    else if (last.type === 'coords') selectLocation(last.location)
    else runRequest((signal) => fetchWeatherByCoords(last.latitude, last.longitude, { signal }), last)
  }, [searchCity, selectLocation, runRequest])

  useEffect(() => {
    const saved = storage.loadLastLocation()
    if (saved?.source === 'geo' || !saved) useMyLocation({ quiet: true })
    else selectLocation(saved)
    return () => requestRef.current?.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    storage.saveUnits(system)
  }, [system])

  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) refresh()
    }, AUTO_REFRESH_MS)
    return () => clearInterval(id)
  }, [refresh])

  useEffect(() => {
    function onVisible() {
      if (document.hidden) return
      const age = fetchedAtRef.current ? Date.now() - fetchedAtRef.current : Infinity
      if (age > STALE_AFTER_MS) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [refresh])

  const latitude = data?.location?.latitude
  const longitude = data?.location?.longitude
  const todayMax = data?.daily?.[0]?.temp_max

  // Fetch Air Quality + Climate Insights asynchronously once coordinates arrive.
  useEffect(() => {
    if (latitude == null || longitude == null) return
    const controller = new AbortController()
    setFactsLoading(true)
    setAqiLoading(true)
    setFacts([])
    setAqi(null)

    fetchInsights(latitude, longitude, { tmax: todayMax, signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setFacts(result.facts ?? [])
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setFactsLoading(false)
      })

    fetchAirQuality(latitude, longitude, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setAqi(result)
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setAqiLoading(false)
      })

    return () => controller.abort()
  }, [latitude, longitude, todayMax])

  // Smooth scroll progress bar + active section spy.
  useEffect(() => {
    function onScroll() {
      const doc = document.documentElement
      const max = doc.scrollHeight - window.innerHeight
      setScrollPct(max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0)

      let currentId = 'section-overview'
      for (const link of SECTION_LINKS) {
        const el = document.getElementById(link.id)
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (rect.top <= 160) currentId = link.id
      }
      setActiveSection(currentId)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [data, aqi, facts])

  // Scroll-triggered reveal animation for cards entering the viewport.
  useEffect(() => {
    if (!data) return
    const nodes = document.querySelectorAll('.reveal')
    if (typeof IntersectionObserver === 'undefined') {
      nodes.forEach((n) => n.classList.add('is-visible'))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [data, aqi, facts])

  // Pointer-reactive metallic spotlight sheen across .metallic-card elements.
  const handlePointerMove = useCallback((event) => {
    const card = event.target.closest?.('.metallic-card')
    if (!card) return
    const rect = card.getBoundingClientRect()
    card.style.setProperty('--mx', `${((event.clientX - rect.left) / rect.width) * 100}%`)
    card.style.setProperty('--my', `${((event.clientY - rect.top) / rect.height) * 100}%`)
  }, [])

  const scrollToSection = (id) => {
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const current = data?.current
  const group = current?.group ?? 'cloudy'
  const isDay = current?.is_day !== false
  const moonHour = Math.floor(now.getTime() / 3_600_000)
  const moon = useMemo(() => moonPhase(new Date(moonHour * 3_600_000)), [moonHour])

  const refreshing = loading && data !== null
  const showSpinner = loading && data === null
  const activeKey = data ? locationKey(data.location.latitude, data.location.longitude) : null

  return (
    <div
      className="app"
      data-weather={group}
      data-daylight={isDay ? 'day' : 'night'}
      onPointerMove={handlePointerMove}
    >
      <div className="app__backdrop" aria-hidden="true" />
      <SkyPhoto group={group} isDay={isDay} onResolved={setHasSkyPhoto} />
      <WeatherBackground
        group={group}
        isDay={isDay}
        windSpeed={current?.wind_speed ?? 0}
        precipitation={current?.precipitation ?? 0}
        cloudCover={current?.cloud_cover ?? 0}
        sunrise={current?.sunrise ?? null}
        sunset={current?.sunset ?? null}
        timeZone={data?.location?.timezone ?? null}
        overPhoto={hasSkyPhoto}
      />
      <div className="app__scrim" aria-hidden="true" />
      <div className="app__grain" aria-hidden="true" />

      {/* Metallic chrome scroll progress bar */}
      <div className="scrollbar-meter" aria-hidden="true">
        <span className="scrollbar-meter__fill" style={{ width: `${scrollPct}%` }} />
      </div>

      {refreshing && <div className="topprogress" role="presentation" />}

      <header className="topbar">
        <div className="topbar__inner">
          <p className="brand">
            <WeatherIcon group="mainly-clear" isDay size={26} className="brand__mark" />
            <span className="brand__text">Weather Dashboard</span>
          </p>

          <div className="topbar__actions">
            {current && (
              <span className="conditionpill" title={`${current.description} · ${moon.name}`}>
                <WeatherIcon group={group} isDay={isDay} size={18} />
                <span className="conditionpill__text">
                  {isDay ? current.description : moon.name}
                </span>
              </span>
            )}
            <UnitToggle system={system} onChange={setSystem} />
          </div>
        </div>
      </header>

      <main className="container">
        <SearchBar
          onSearchCity={searchCity}
          onSelectLocation={selectLocation}
          onUseMyLocation={() => useMyLocation()}
          geolocating={geolocating}
          busy={loading}
        />

        {/* Quick-switch world cities for instant interactive exploration */}
        <div className="quickcities" role="navigation" aria-label="Featured global cities">
          <span className="quickcities__label">Explore</span>
          <div className="quickcities__track">
            {QUICK_CITIES.map((city) => {
              const key = locationKey(city.latitude, city.longitude)
              const isCurrent = activeKey === key
              return (
                <button
                  key={city.name}
                  type="button"
                  className={`chip chip--metal${isCurrent ? ' is-active' : ''}`}
                  disabled={loading}
                  onClick={() => selectLocation(city)}
                >
                  {city.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="toolbar">
          <SearchHistory
            history={history}
            activeKey={activeKey}
            onSelect={selectLocation}
            onClear={() => {
              setHistory([])
              storage.clearHistory()
            }}
            disabled={loading}
          />

          {fetchedAt && (
            <div className="freshness">
              <span
                className={`freshness__dot${refreshing ? ' is-busy' : ''}${
                  !refreshing && now.getTime() - fetchedAt > STALE_WARN_MS ? ' is-stale' : ''
                }`}
                aria-hidden="true"
              />
              <span className="freshness__text">Updated {formatAge(now.getTime() - fetchedAt)}</span>
              <button
                type="button"
                className="btn btn--icon"
                onClick={refresh}
                disabled={loading}
                title="Refresh now"
                aria-label="Refresh weather data"
              >
                <Icon name="refresh" size={16} className={refreshing ? 'spin' : undefined} />
              </button>
            </div>
          )}
        </div>

        {/* Sticky metallic section jump pills */}
        {data && (
          <nav className="section-nav" aria-label="Jump to section">
            {SECTION_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`section-nav__pill${activeSection === item.id ? ' is-active' : ''}`}
                onClick={() => scrollToSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {error && <ErrorMessage kind={error.kind} message={error.message} onRetry={refresh} />}

        {showSpinner && <Spinner />}

        {data && (
          <div className={`content${refreshing ? ' is-refreshing' : ''}`}>
            <CurrentWeather location={data.location} current={data.current} system={system} now={now} />
            <AtmosphereTelemetry
              current={data.current}
              location={data.location}
              system={system}
              now={now}
              moon={moon}
            />
            <AirQuality aqi={aqi} loading={aqiLoading} />
            <TempChart daily={data.daily} hourly={data.hourly} system={system} />
            <HourlyForecast hourly={data.hourly} system={system} />
            <DailyForecast daily={data.daily} system={system} />
            <Insights facts={facts} loading={factsLoading} locationName={data.location.name} />
          </div>
        )}
      </main>

      <footer className="footer">
        <p>
          Live forecast, air quality &amp; ERA5 climate data by{' '}
          <a href="https://open-meteo.com" target="_blank" rel="noreferrer noopener">
            Open-Meteo
          </a>{' '}
          · 100% static · Zero cold start
        </p>
      </footer>
    </div>
  )
}
