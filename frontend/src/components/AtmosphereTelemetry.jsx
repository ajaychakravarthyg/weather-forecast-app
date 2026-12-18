import { skyPosition } from '../utils/celestial'
import {
  formatDuration,
  formatTemp,
  formatWind,
  windDirection,
} from '../utils/units'
import { formatClock } from '../utils/weather'

function dewPointComfort(dewC) {
  if (dewC == null) return '—'
  if (dewC < 10) return 'Crisp & dry'
  if (dewC < 16) return 'Comfortable'
  if (dewC < 20) return 'Slightly humid'
  if (dewC < 24) return 'Muggy'
  return 'Oppressive'
}

export default function AtmosphereTelemetry({ current, location, system, now, moon }) {
  const sky = skyPosition(now, {
    sunrise: current.sunrise,
    sunset: current.sunset,
    timeZone: location.timezone,
  })

  // Compute sun orb coordinates along a semicircle from x=20..220, y=104, radius=100.
  const sunProgress = sky.isDaylight ? sky.progress : 0
  const theta = Math.PI * (1 - sunProgress)
  const cx = 120 + 96 * Math.cos(theta)
  const cy = 104 - 84 * Math.sin(theta)

  const windDeg = current.wind_direction ?? 0
  const illuminationPct = Math.round((moon?.illumination ?? 0) * 100)

  return (
    <section id="section-telemetry" className="telemetry-grid reveal" aria-label="Sun, wind, and lunar telemetry">
      {/* 1. Live Solar Arc */}
      <article className="card metallic-card tele-card">
        <header className="tele-card__head">
          <h2 className="tele-card__title">Solar Path</h2>
          <span className="metal-pill">
            {sky.isDaylight ? `${Math.round(sky.progress * 100)}% daylight` : 'After sunset'}
          </span>
        </header>

        <div className="sun-arc">
          <svg viewBox="0 0 240 122" className="sun-arc__svg" role="img" aria-label="Sun trajectory arc">
            <defs>
              <linearGradient id="solarStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="50%" stopColor="#fde68a" />
                <stop offset="100%" stopColor="#fb7185" />
              </linearGradient>
              <radialGradient id="sunGlow">
                <stop offset="0%" stopColor="#fff7cc" />
                <stop offset="50%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* Horizon line */}
            <line x1="12" y1="104" x2="228" y2="104" stroke="rgba(255,255,255,0.18)" strokeDasharray="3 4" />
            {/* Base arc */}
            <path
              d="M 24 104 A 96 84 0 0 1 216 104"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Illuminated arc */}
            {sky.isDaylight && (
              <path
                d={`M 24 104 A 96 84 0 0 1 ${cx.toFixed(1)} ${cy.toFixed(1)}`}
                fill="none"
                stroke="url(#solarStroke)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}
            {/* Live sun orb */}
            {sky.isDaylight ? (
              <g className="sun-arc__orb">
                <circle cx={cx} cy={cy} r="15" fill="url(#sunGlow)" opacity="0.65" />
                <circle cx={cx} cy={cy} r="6.5" fill="#fff7d6" stroke="#f59e0b" strokeWidth="1.5" />
              </g>
            ) : (
              <text x="120" y="64" textAnchor="middle" fill="#94a3b8" fontSize="11.5">
                Sun below horizon
              </text>
            )}
          </svg>
        </div>

        <div className="tele-card__foot">
          <div>
            <span className="tele-kv__k">Sunrise</span>
            <strong className="tele-kv__v">{formatClock(current.sunrise)}</strong>
          </div>
          <div>
            <span className="tele-kv__k">Daylight</span>
            <strong className="tele-kv__v">{formatDuration(current.daylight_duration)}</strong>
          </div>
          <div>
            <span className="tele-kv__k">Sunset</span>
            <strong className="tele-kv__v">{formatClock(current.sunset)}</strong>
          </div>
        </div>
      </article>

      {/* 2. Brushed-Steel Wind Compass */}
      <article className="card metallic-card tele-card">
        <header className="tele-card__head">
          <h2 className="tele-card__title">Wind Compass</h2>
          <span className="metal-pill">
            {windDirection(current.wind_direction) || '—'} · {current.wind_direction != null ? `${Math.round(current.wind_direction)}°` : '—'}
          </span>
        </header>

        <div className="compass">
          <svg viewBox="0 0 140 140" className="compass__svg" role="img" aria-label={`Wind from ${windDirection(current.wind_direction)}`}>
            <defs>
              <linearGradient id="bezel" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.6" />
                <stop offset="50%" stopColor="#475569" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.55" />
              </linearGradient>
            </defs>
            <circle cx="70" cy="70" r="58" fill="rgba(8,15,28,0.45)" stroke="url(#bezel)" strokeWidth="2" />
            <circle cx="70" cy="70" r="46" fill="none" stroke="rgba(255,255,255,0.1)" strokeDasharray="2 5" />
            <text x="70" y="23" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700">N</text>
            <text x="119" y="74" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600">E</text>
            <text x="70" y="124" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600">S</text>
            <text x="21" y="74" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600">W</text>
            <g className="compass__needle" style={{ transform: `rotate(${windDeg}deg)`, transformOrigin: '70px 70px' }}>
              <polygon points="70,27 75,70 70,64 65,70" fill="#60a5fa" />
              <polygon points="70,113 75,70 70,76 65,70" fill="rgba(255,255,255,0.28)" />
              <circle cx="70" cy="70" r="5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
            </g>
          </svg>
        </div>

        <div className="tele-card__foot">
          <div>
            <span className="tele-kv__k">Speed</span>
            <strong className="tele-kv__v">{formatWind(current.wind_speed, system)}</strong>
          </div>
          <div>
            <span className="tele-kv__k">Gusts</span>
            <strong className="tele-kv__v">{formatWind(current.wind_gusts, system)}</strong>
          </div>
        </div>
      </article>

      {/* 3. Lunar & Dew Point Comfort */}
      <article className="card metallic-card tele-card">
        <header className="tele-card__head">
          <h2 className="tele-card__title">Moon &amp; Comfort</h2>
          <span className="metal-pill">{illuminationPct}% lit</span>
        </header>

        <div className="lunar">
          <div className="lunar__disc" aria-hidden="true">
            <div
              className="lunar__lit"
              style={{ opacity: 0.25 + (moon?.illumination ?? 0.5) * 0.75 }}
            />
          </div>
          <div className="lunar__info">
            <p className="lunar__phase">{moon?.name ?? 'Lunar cycle'}</p>
            <p className="lunar__age">
              Day {moon?.age != null ? moon.age.toFixed(1) : '—'} of 29.5-day cycle
            </p>
          </div>
        </div>

        <div className="tele-card__foot">
          <div>
            <span className="tele-kv__k">Dew point</span>
            <strong className="tele-kv__v">
              {formatTemp(current.dew_point, system, { withUnit: true })}
            </strong>
          </div>
          <div>
            <span className="tele-kv__k">Air feel</span>
            <strong className="tele-kv__v">{dewPointComfort(current.dew_point)}</strong>
          </div>
        </div>
      </article>
    </section>
  )
}
