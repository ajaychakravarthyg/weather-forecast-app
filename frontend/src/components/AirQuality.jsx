import Icon from './Icon'

function aqiMeta(aqi) {
  if (aqi == null) return { label: 'Unavailable', color: '#94a3b8', advice: 'Air quality data unavailable.' }
  if (aqi <= 50) {
    return {
      label: 'Good',
      color: '#34d399',
      advice: 'Clean air — ideal for outdoor workouts, running, and open windows.',
    }
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      color: '#fbbf24',
      advice: 'Acceptable air quality; unusually sensitive individuals should pace prolonged exertion.',
    }
  }
  if (aqi <= 150) {
    return {
      label: 'Unhealthy (Sensitive)',
      color: '#fb923c',
      advice: 'Sensitive groups should limit long outdoor activity; general public mostly unaffected.',
    }
  }
  if (aqi <= 200) {
    return {
      label: 'Unhealthy',
      color: '#f87171',
      advice: 'Reduce intense outdoor activity; consider indoor ventilation with filtration.',
    }
  }
  if (aqi <= 300) {
    return {
      label: 'Very Unhealthy',
      color: '#c084fc',
      advice: 'Avoid prolonged outdoor exertion; keep windows closed.',
    }
  }
  return {
    label: 'Hazardous',
    color: '#ef4444',
    advice: 'Health alert — stay indoors with air filtration if possible.',
  }
}

function fmt(val, unit = 'µg/m³') {
  if (val == null) return '—'
  const rounded = val < 10 ? val.toFixed(1) : Math.round(val)
  return `${rounded} ${unit}`
}

export default function AirQuality({ aqi, loading }) {
  if (!aqi && !loading) return null

  const score = aqi?.us_aqi ?? null
  const meta = aqiMeta(score)
  const pct = score == null ? 0 : Math.min(100, Math.max(2, (score / 300) * 100))

  const pollutants = [
    { label: 'PM2.5', value: fmt(aqi?.pm2_5), desc: 'Fine particles' },
    { label: 'PM10', value: fmt(aqi?.pm10), desc: 'Coarse dust' },
    { label: 'Ozone (O₃)', value: fmt(aqi?.ozone), desc: 'Ground-level' },
    { label: 'NO₂', value: fmt(aqi?.no2), desc: 'Nitrogen dioxide' },
    { label: 'SO₂', value: fmt(aqi?.so2), desc: 'Sulphur dioxide' },
    { label: 'CO', value: fmt(aqi?.co), desc: 'Carbon monoxide' },
  ]

  return (
    <section id="section-aqi" className="card metallic-card aqi reveal" aria-label="Air quality">
      <header className="card__header">
        <div>
          <h2 className="card__title">Air Quality &amp; Pollutants</h2>
          <p className="card__hint">Live atmospheric particulate &amp; gas telemetry</p>
        </div>
        {aqi?.european_aqi != null && (
          <span className="metal-pill">EU AQI {Math.round(aqi.european_aqi)}</span>
        )}
      </header>

      {loading && !aqi ? (
        <div className="aqi__skeleton">Loading air quality telemetry…</div>
      ) : (
        <div className="aqi__body">
          <div className="aqi__hero">
            <div className="aqi__score-wrap">
              <span className="aqi__score" style={{ color: meta.color }}>
                {score == null ? '—' : Math.round(score)}
              </span>
              <div className="aqi__badge-col">
                <span className="aqi__band" style={{ borderColor: meta.color, color: meta.color }}>
                  <Icon name="wind" size={13} />
                  {meta.label}
                </span>
                <span className="aqi__scale-label">US AQI Scale (0–500)</span>
              </div>
            </div>

            <div className="aqi__gauge" role="img" aria-label={`US AQI ${score ?? 'unknown'}, ${meta.label}`}>
              <div className="aqi__gauge-track">
                <span className="aqi__gauge-thumb" style={{ left: `${pct}%`, borderColor: meta.color }} />
              </div>
              <div className="aqi__gauge-stops">
                <span>0 Good</span>
                <span>50</span>
                <span>100</span>
                <span>150</span>
                <span>200+</span>
              </div>
            </div>

            <p className="aqi__advice">{meta.advice}</p>
          </div>

          <dl className="aqi__grid">
            {pollutants.map((p) => (
              <div className="aqi__tile" key={p.label}>
                <dt className="aqi__tile-label">{p.label}</dt>
                <dd className="aqi__tile-val">{p.value}</dd>
                <span className="aqi__tile-desc">{p.desc}</span>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  )
}
