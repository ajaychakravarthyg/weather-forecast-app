import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { CHART_SURFACE, GRID_LINE, INK_MUTED, SERIES_COOL, SERIES_WARM } from '../theme'
import { convertWind, tempValue, unitLabels } from '../utils/units'
import { formatDayMonth, formatHourShort, formatWeekday } from '../utils/weather'

const DAILY = 'daily'
const H24 = 'h24'
const H48 = 'h48'

const METRIC_TEMP = 'temp'
const METRIC_RAIN = 'rain'
const METRIC_WIND = 'wind'

export default function TempChart({ daily, hourly, system }) {
  const [range, setRange] = useState(DAILY)
  const [metric, setMetric] = useState(METRIC_TEMP)

  const tempUnit = unitLabels[system].temp
  const windUnit = unitLabels[system].wind

  const { data, warmLabel, coolLabel, unitSuffix, title, tickInterval } = useMemo(() => {
    const isHourly = range !== DAILY
    const slice = range === H24 ? hourly.slice(0, 24) : hourly

    if (metric === METRIC_RAIN) {
      if (isHourly) {
        return {
          warmLabel: 'Humidity',
          coolLabel: 'Rain chance',
          unitSuffix: '%',
          title: `Rain & Humidity — next ${slice.length} hours`,
          tickInterval: range === H48 ? 5 : 2,
          data: slice.map((hour, index) => ({
            key: hour.time,
            axisLabel: index === 0 ? 'Now' : formatHourShort(hour.time),
            tooltipLabel: formatHourShort(hour.time),
            a: hour.humidity == null ? null : Math.round(hour.humidity),
            b: hour.precipitation_probability == null ? null : Math.round(hour.precipitation_probability),
          })),
        }
      }
      return {
        warmLabel: 'Rain chance',
        coolLabel: 'UV peak ×10',
        unitSuffix: '',
        title: 'Rain chance & UV — next 7 days',
        tickInterval: 0,
        data: daily.map((day, index) => ({
          key: day.date,
          axisLabel: formatWeekday(day.date, { isToday: index === 0 }),
          tooltipLabel: `${formatWeekday(day.date, { isToday: index === 0 })}, ${formatDayMonth(day.date)}`,
          a: day.precipitation_probability == null ? null : Math.round(day.precipitation_probability),
          b: day.uv_index_max == null ? null : Math.round(day.uv_index_max * 10),
        })),
      }
    }

    if (metric === METRIC_WIND) {
      if (isHourly) {
        return {
          warmLabel: 'Gusts',
          coolLabel: 'Wind speed',
          unitSuffix: ` ${windUnit}`,
          title: `Wind & Gusts — next ${slice.length} hours`,
          tickInterval: range === H48 ? 5 : 2,
          data: slice.map((hour, index) => ({
            key: hour.time,
            axisLabel: index === 0 ? 'Now' : formatHourShort(hour.time),
            tooltipLabel: formatHourShort(hour.time),
            a: hour.wind_gusts == null ? null : Math.round(convertWind(hour.wind_gusts, system)),
            b: hour.wind_speed == null ? null : Math.round(convertWind(hour.wind_speed, system)),
          })),
        }
      }
      return {
        warmLabel: 'Max gusts',
        coolLabel: 'Max wind',
        unitSuffix: ` ${windUnit}`,
        title: 'Wind & Gusts — next 7 days',
        tickInterval: 0,
        data: daily.map((day, index) => ({
          key: day.date,
          axisLabel: formatWeekday(day.date, { isToday: index === 0 }),
          tooltipLabel: `${formatWeekday(day.date, { isToday: index === 0 })}, ${formatDayMonth(day.date)}`,
          a: day.wind_gusts_max == null ? null : Math.round(convertWind(day.wind_gusts_max, system)),
          b: day.wind_speed_max == null ? null : Math.round(convertWind(day.wind_speed_max, system)),
        })),
      }
    }

    // Temperature mode
    if (isHourly) {
      return {
        warmLabel: 'Temperature',
        coolLabel: 'Feels like',
        unitSuffix: tempUnit,
        title: `Temperature trend — next ${slice.length} hours`,
        tickInterval: range === H48 ? 5 : 2,
        data: slice.map((hour, index) => ({
          key: hour.time,
          axisLabel: index === 0 ? 'Now' : formatHourShort(hour.time),
          tooltipLabel: formatHourShort(hour.time),
          a: tempValue(hour.temperature, system),
          b: tempValue(hour.apparent_temperature, system),
        })),
      }
    }

    return {
      warmLabel: 'High',
      coolLabel: 'Low',
      unitSuffix: tempUnit,
      title: 'Temperature trend — next 7 days',
      tickInterval: 0,
      data: daily.map((day, index) => ({
        key: day.date,
        axisLabel: formatWeekday(day.date, { isToday: index === 0 }),
        tooltipLabel: `${formatWeekday(day.date, { isToday: index === 0 })}, ${formatDayMonth(day.date)}`,
        a: tempValue(day.temp_max, system),
        b: tempValue(day.temp_min, system),
      })),
    }
  }, [range, metric, daily, hourly, system, tempUnit, windUnit])

  const { domain, ticks } = useMemo(() => {
    const values = data.flatMap((point) => [point.a, point.b]).filter((v) => v != null)
    if (!values.length) return { domain: ['auto', 'auto'], ticks: undefined }

    const lo = metric === METRIC_TEMP ? Math.min(...values) : 0
    const hi = Math.max(...values, metric === METRIC_RAIN ? 100 : 10)
    const pad = metric === METRIC_TEMP ? Math.max(1, (hi - lo) * 0.12) : 0
    const step = [1, 2, 5, 10, 20, 25, 50].find((candidate) => (hi + pad - (lo - pad)) / candidate <= 6) ?? 25
    const min = metric === METRIC_TEMP ? Math.floor((lo - pad) / step) * step : 0
    const max = Math.ceil((hi + pad) / step) * step

    const tickValues = []
    for (let value = min; value <= max + 1e-9; value += step) tickValues.push(Math.round(value))
    return { domain: [min, max], ticks: tickValues }
  }, [data, metric])

  const yTickFmt = (value) => {
    if (metric === METRIC_TEMP) return `${value}°`
    if (metric === METRIC_RAIN) return `${value}%`
    return `${value}`
  }

  return (
    <section id="section-chart" className="card metallic-card chart reveal" aria-label="Interactive weather trends">
      <header className="card__header card__header--wrap">
        <div>
          <h2 className="card__title">{title}</h2>
          <p className="card__hint">Switch metrics &amp; horizons interactively</p>
        </div>

        <div className="chart__controls">
          <div className="segmented" role="group" aria-label="Chart metric">
            <button
              type="button"
              className={`segmented__btn${metric === METRIC_TEMP ? ' is-active' : ''}`}
              aria-pressed={metric === METRIC_TEMP}
              onClick={() => setMetric(METRIC_TEMP)}
            >
              Temp
            </button>
            <button
              type="button"
              className={`segmented__btn${metric === METRIC_RAIN ? ' is-active' : ''}`}
              aria-pressed={metric === METRIC_RAIN}
              onClick={() => setMetric(METRIC_RAIN)}
            >
              Rain
            </button>
            <button
              type="button"
              className={`segmented__btn${metric === METRIC_WIND ? ' is-active' : ''}`}
              aria-pressed={metric === METRIC_WIND}
              onClick={() => setMetric(METRIC_WIND)}
            >
              Wind
            </button>
          </div>

          <div className="segmented" role="group" aria-label="Chart range">
            <button
              type="button"
              className={`segmented__btn${range === DAILY ? ' is-active' : ''}`}
              aria-pressed={range === DAILY}
              onClick={() => setRange(DAILY)}
            >
              7d
            </button>
            <button
              type="button"
              className={`segmented__btn${range === H24 ? ' is-active' : ''}`}
              aria-pressed={range === H24}
              onClick={() => setRange(H24)}
            >
              24h
            </button>
            <button
              type="button"
              className={`segmented__btn${range === H48 ? ' is-active' : ''}`}
              aria-pressed={range === H48}
              onClick={() => setRange(H48)}
            >
              48h
            </button>
          </div>
        </div>
      </header>

      <ul className="legend">
        <li className="legend__item">
          <span className="legend__key" style={{ background: SERIES_WARM }} aria-hidden="true" />
          {warmLabel}
        </li>
        <li className="legend__item">
          <span className="legend__key" style={{ background: SERIES_COOL }} aria-hidden="true" />
          {coolLabel}
        </li>
      </ul>

      <div className="chart__canvas">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -14 }}>
            <defs>
              <linearGradient id="fillWarm" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SERIES_WARM} stopOpacity={0.26} />
                <stop offset="100%" stopColor={SERIES_WARM} stopOpacity={0} />
              </linearGradient>
              <linearGradient id="fillCool" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SERIES_COOL} stopOpacity={0.26} />
                <stop offset="100%" stopColor={SERIES_COOL} stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid stroke={GRID_LINE} strokeWidth={1} vertical={false} />

            <XAxis
              dataKey="axisLabel"
              interval={tickInterval}
              tick={{ fill: INK_MUTED, fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              minTickGap={4}
            />
            <YAxis
              domain={domain}
              ticks={ticks}
              tick={{ fill: INK_MUTED, fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={yTickFmt}
              width={56}
            />

            <Tooltip
              content={<ChartTooltip warmLabel={warmLabel} coolLabel={coolLabel} unit={unitSuffix} />}
              cursor={{ stroke: 'rgba(255,255,255,0.34)', strokeWidth: 1 }}
            />

            <Area
              type="monotone"
              dataKey="b"
              name={coolLabel}
              stroke={SERIES_COOL}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="url(#fillCool)"
              dot={false}
              activeDot={{ r: 5, fill: SERIES_COOL, stroke: CHART_SURFACE, strokeWidth: 2 }}
              isAnimationActive
              animationDuration={550}
            />
            <Area
              type="monotone"
              dataKey="a"
              name={warmLabel}
              stroke={SERIES_WARM}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="url(#fillWarm)"
              dot={false}
              activeDot={{ r: 5, fill: SERIES_WARM, stroke: CHART_SURFACE, strokeWidth: 2 }}
              isAnimationActive
              animationDuration={550}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function ChartTooltip({ active, payload, warmLabel, coolLabel, unit }) {
  if (!active || !payload?.length) return null

  const point = payload[0].payload
  const rows = [
    { label: warmLabel, value: point.a, color: SERIES_WARM },
    { label: coolLabel, value: point.b, color: SERIES_COOL },
  ]

  return (
    <div className="tooltip">
      <p className="tooltip__title">{point.tooltipLabel}</p>
      {rows.map((row) => (
        <p className="tooltip__row" key={row.label}>
          <span className="tooltip__key" style={{ background: row.color }} aria-hidden="true" />
          <strong className="tooltip__value">{row.value == null ? '—' : `${row.value}${unit}`}</strong>
          <span className="tooltip__label">{row.label}</span>
        </p>
      ))}
    </div>
  )
}
