import { useEffect, useRef, useState } from 'react'

import {
  formatPercent,
  formatPressure,
  formatTemp,
  formatVisibility,
  formatWind,
  uvBand,
} from '../utils/units'
import { formatHour } from '../utils/weather'
import Icon from './Icon'
import WeatherIcon from './WeatherIcon'

/**
 * Interactive 48-hour horizontally scrollable strip with metallic scroll
 * controls and a click-to-inspect detail drawer for any selected hour.
 */
export default function HourlyForecast({ hourly, system }) {
  const scrollerRef = useRef(null)
  const [selectedIndex, setSelectedIndex] = useState(0)

  // Reset selection when a new city loads.
  useEffect(() => {
    setSelectedIndex(0)
    if (scrollerRef.current) scrollerRef.current.scrollTo({ left: 0, behavior: 'smooth' })
  }, [hourly?.[0]?.time])

  const scrollStrip = (direction) => {
    const el = scrollerRef.current
    if (!el) return
    el.scrollBy({ left: direction * 340, behavior: 'smooth' })
  }

  const active = hourly[selectedIndex] ?? hourly[0]

  return (
    <section id="section-hourly" className="card metallic-card reveal" aria-label="Hourly forecast">
      <header className="card__header">
        <div>
          <h2 className="card__title">Next {hourly.length} hours</h2>
          <p className="card__hint">Scroll or tap any hour to inspect live telemetry</p>
        </div>

        <div className="scroll-controls" role="group" aria-label="Scroll hourly forecast">
          <button
            type="button"
            className="btn btn--icon btn--metal"
            onClick={() => scrollStrip(-1)}
            aria-label="Scroll hours left"
          >
            ‹
          </button>
          <button
            type="button"
            className="btn btn--icon btn--metal"
            onClick={() => scrollStrip(1)}
            aria-label="Scroll hours right"
          >
            ›
          </button>
        </div>
      </header>

      <ul className="hourly" ref={scrollerRef}>
        {hourly.map((hour, index) => {
          const isSelected = index === selectedIndex
          return (
            <li key={hour.time} className="hourly__slot">
              <button
                type="button"
                className={`hourly__cell${index === 0 ? ' is-now' : ''}${isSelected ? ' is-selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedIndex(index)}
              >
                <span className="hourly__time">{formatHour(hour.time, { isNow: index === 0 })}</span>
                <WeatherIcon group={hour.group} isDay={hour.is_day} size={30} className="hourly__icon" />
                <span className="hourly__temp">{formatTemp(hour.temperature, system)}</span>
                <span className="hourly__wind">{formatWind(hour.wind_speed, system)}</span>
                <span className="hourly__pop">
                  {hour.precipitation_probability ? (
                    <>
                      <Icon name="droplet" size={11} />
                      {formatPercent(hour.precipitation_probability)}
                    </>
                  ) : null}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {active && (
        <div className="hour-detail" role="region" aria-label="Selected hour details">
          <div className="hour-detail__head">
            <div className="hour-detail__title-wrap">
              <WeatherIcon group={active.group} isDay={active.is_day} size={24} />
              <strong>
                {formatHour(active.time, { isNow: selectedIndex === 0 })} · {active.description}
              </strong>
            </div>
            <span className="metal-pill">
              Feels {formatTemp(active.apparent_temperature, system, { withUnit: true })}
            </span>
          </div>

          <dl className="hour-detail__grid">
            <div>
              <dt>Dew Point</dt>
              <dd>{formatTemp(active.dew_point, system, { withUnit: true })}</dd>
            </div>
            <div>
              <dt>Humidity</dt>
              <dd>{formatPercent(active.humidity)}</dd>
            </div>
            <div>
              <dt>Wind / Gusts</dt>
              <dd>
                {formatWind(active.wind_speed, system)} / {formatWind(active.wind_gusts, system)}
              </dd>
            </div>
            <div>
              <dt>Cloud Cover</dt>
              <dd>{formatPercent(active.cloud_cover)}</dd>
            </div>
            <div>
              <dt>Pressure</dt>
              <dd>{formatPressure(active.pressure, system)}</dd>
            </div>
            <div>
              <dt>Visibility</dt>
              <dd>{formatVisibility(active.visibility, system)}</dd>
            </div>
            <div>
              <dt>UV Index</dt>
              <dd>
                {active.uv_index == null
                  ? '—'
                  : `${Math.round(active.uv_index * 10) / 10} ${uvBand(active.uv_index)}`}
              </dd>
            </div>
            <div>
              <dt>Rain Chance</dt>
              <dd>{formatPercent(active.precipitation_probability)}</dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  )
}
