import { useState } from 'react'

import {
  formatDuration,
  formatPercent,
  formatPrecip,
  formatTemp,
  formatWind,
  uvBand,
} from '../utils/units'
import { formatClock, formatDayMonth, formatWeekday } from '../utils/weather'
import Icon from './Icon'
import WeatherIcon from './WeatherIcon'

/**
 * Interactive 7-day outlook. Click any day row to smoothly expand its detailed
 * breakdown (feels-like range, sunrise/sunset, wind gusts, precipitation, UV).
 */
export default function DailyForecast({ daily, system }) {
  const [openDate, setOpenDate] = useState(null)

  const mins = daily.map((d) => d.temp_min).filter((v) => v != null)
  const maxes = daily.map((d) => d.temp_max).filter((v) => v != null)
  const weekMin = mins.length ? Math.min(...mins) : 0
  const weekMax = maxes.length ? Math.max(...maxes) : 1
  const span = weekMax - weekMin || 1

  return (
    <section id="section-daily" className="card metallic-card reveal" aria-label="7-day forecast">
      <header className="card__header">
        <div>
          <h2 className="card__title">7-day forecast</h2>
          <p className="card__hint">Click any day to expand sunrise, gusts, UV &amp; rain totals</p>
        </div>
      </header>

      <ul className="daily">
        {daily.map((day, index) => {
          const left = ((day.temp_min - weekMin) / span) * 100
          const width = ((day.temp_max - day.temp_min) / span) * 100
          const expanded = openDate === day.date

          return (
            <li className={`daily__item${expanded ? ' is-expanded' : ''}`} key={day.date}>
              <button
                type="button"
                className="daily__row"
                aria-expanded={expanded}
                onClick={() => setOpenDate(expanded ? null : day.date)}
              >
                <div className="daily__day">
                  <span className="daily__weekday">{formatWeekday(day.date, { isToday: index === 0 })}</span>
                  <span className="daily__date">{formatDayMonth(day.date)}</span>
                </div>

                <WeatherIcon group={day.group} isDay size={26} className="daily__icon" />

                <span className="daily__desc">{day.description}</span>

                <span className="daily__pop" title="Chance of precipitation">
                  {day.precipitation_probability ? (
                    <>
                      <Icon name="droplet" size={12} />
                      {formatPercent(day.precipitation_probability)}
                    </>
                  ) : null}
                </span>

                <span className="daily__min">{formatTemp(day.temp_min, system)}</span>

                <span className="daily__bar" aria-hidden="true">
                  <span
                    className="daily__bar-fill"
                    style={{ left: `${Math.max(0, left)}%`, width: `${Math.max(6, width)}%` }}
                  />
                </span>

                <span className="daily__max">{formatTemp(day.temp_max, system)}</span>
                <span className={`daily__chev${expanded ? ' is-open' : ''}`} aria-hidden="true">
                  ▾
                </span>
              </button>

              {expanded && (
                <dl className="daily__drawer">
                  <div>
                    <dt>Feels Like</dt>
                    <dd>
                      {formatTemp(day.apparent_temp_min, system)} – {formatTemp(day.apparent_temp_max, system, { withUnit: true })}
                    </dd>
                  </div>
                  <div>
                    <dt>Sunrise / Sunset</dt>
                    <dd>
                      {formatClock(day.sunrise)} · {formatClock(day.sunset)}
                    </dd>
                  </div>
                  <div>
                    <dt>Daylight</dt>
                    <dd>{formatDuration(day.daylight_duration)}</dd>
                  </div>
                  <div>
                    <dt>Precipitation</dt>
                    <dd>
                      {formatPrecip(day.precipitation_sum, system)} ({formatPercent(day.precipitation_probability)})
                    </dd>
                  </div>
                  <div>
                    <dt>Max Wind / Gusts</dt>
                    <dd>
                      {formatWind(day.wind_speed_max, system)} / {formatWind(day.wind_gusts_max, system)}
                    </dd>
                  </div>
                  <div>
                    <dt>Peak UV</dt>
                    <dd>
                      {day.uv_index_max == null
                        ? '—'
                        : `${Math.round(day.uv_index_max * 10) / 10} (${uvBand(day.uv_index_max)})`}
                    </dd>
                  </div>
                </dl>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
