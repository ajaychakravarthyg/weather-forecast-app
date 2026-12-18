/**
 * Derived local climate facts computed client-side from Open-Meteo's free ERA5
 * archive API (https://archive-api.open-meteo.com/v1/archive).
 */

const ARCHIVE_LAG_DAYS = 7
const CLIMATOLOGY_YEARS = 5
const WINDOW_DAYS = 30
const MIN_DAYS_IN_MONTH = 25

const MONSOON_SHARE = 0.7
const MONSOON_MIN_MM = 300
const ARID_ANNUAL_MM = 250

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const ARCHIVE_FIELDS = ['temperature_2m_mean', 'temperature_2m_max', 'precipitation_sum']

const DAY_MS = 86_400_000

function todayUtc() {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS)
}

function shiftYear(date, delta) {
  const targetYear = date.getUTCFullYear() + delta
  const month = date.getUTCMonth()
  const day = date.getUTCDate()
  const shifted = new Date(Date.UTC(targetYear, month, day))
  // Feb 29 -> Feb 28 in non-leap years.
  if (shifted.getUTCMonth() !== month) {
    return new Date(Date.UTC(targetYear, month, 28))
  }
  return shifted
}

function toIsoDate(date) {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseIsoDate(stamp) {
  if (!stamp || typeof stamp !== 'string') return null
  const parts = stamp.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
}

function formatDayMonth(date) {
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`
}

function mean(values) {
  if (!values.length) return null
  return values.reduce((acc, v) => acc + v, 0) / values.length
}

export function archiveDateRange() {
  const end = addDays(todayUtc(), -ARCHIVE_LAG_DAYS)
  const start = new Date(Date.UTC(end.getUTCFullYear() - CLIMATOLOGY_YEARS, 0, 1))
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) }
}

class Climate {
  constructor(payload) {
    const daily = payload?.daily ?? {}
    const times = daily.time ?? []
    const means = daily.temperature_2m_mean ?? []
    const maxes = daily.temperature_2m_max ?? []
    const precip = daily.precipitation_sum ?? []

    this.tempMean = new Map()
    this.tempMax = new Map()
    this.precip = new Map()

    for (let i = 0; i < times.length; i += 1) {
      const iso = times[i]
      if (!iso) continue
      if (i < means.length && means[i] !== null && means[i] !== undefined) {
        this.tempMean.set(iso, means[i])
      }
      if (i < maxes.length && maxes[i] !== null && maxes[i] !== undefined) {
        this.tempMax.set(iso, maxes[i])
      }
      if (i < precip.length && precip[i] !== null && precip[i] !== undefined) {
        this.precip.set(iso, precip[i])
      }
    }
  }

  window(start, end) {
    const temps = []
    let rain = 0
    let seenRain = false
    for (let cur = start; cur.getTime() <= end.getTime(); cur = addDays(cur, 1)) {
      const iso = toIsoDate(cur)
      if (this.tempMean.has(iso)) temps.push(this.tempMean.get(iso))
      if (this.precip.has(iso)) {
        rain += this.precip.get(iso)
        seenRain = true
      }
    }
    return [mean(temps), seenRain ? rain : null]
  }

  monthlyRainfall() {
    const totals = new Map()
    const counts = new Map()
    for (const [iso, value] of this.precip.entries()) {
      const ym = iso.slice(0, 7) // YYYY-MM
      totals.set(ym, (totals.get(ym) ?? 0) + value)
      counts.set(ym, (counts.get(ym) ?? 0) + 1)
    }

    const byMonth = new Map()
    for (const [ym, total] of totals.entries()) {
      if ((counts.get(ym) ?? 0) >= MIN_DAYS_IN_MONTH) {
        const month = Number(ym.slice(5, 7))
        if (!byMonth.has(month)) byMonth.set(month, [])
        byMonth.get(month).push(total)
      }
    }

    const result = new Map()
    for (const [month, values] of byMonth.entries()) {
      if (values.length) result.set(month, mean(values))
    }
    return result
  }

  normalMaxAround(target, spread = 3) {
    const values = []
    const targetMonth = target.getUTCMonth()
    const targetDay = target.getUTCDate()

    for (const [iso, value] of this.tempMax.entries()) {
      const day = parseIsoDate(iso)
      if (!day) continue
      const samePeriod = new Date(Date.UTC(day.getUTCFullYear(), targetMonth, targetDay))
      if (samePeriod.getUTCMonth() !== targetMonth) continue
      const diffDays = Math.abs((day.getTime() - samePeriod.getTime()) / DAY_MS)
      if (diffDays <= spread) values.push(value)
    }
    return mean(values)
  }
}

export function buildFacts(payload, todayMax = null) {
  const climate = new Climate(payload)
  const facts = []

  const today = todayUtc()
  const end = addDays(today, -ARCHIVE_LAG_DAYS)
  const start = addDays(end, -(WINDOW_DAYS - 1))
  const prevEnd = shiftYear(end, -1)
  const prevStart = shiftYear(start, -1)

  const [nowTemp, nowRain] = climate.window(start, end)
  const [wasTemp, wasRain] = climate.window(prevStart, prevEnd)

  const period = `${formatDayMonth(start)}–${formatDayMonth(end)}`

  // Year on year: temperature
  if (nowTemp !== null && wasTemp !== null) {
    const delta = nowTemp - wasTemp
    const headline =
      Math.abs(delta) < 0.3
        ? 'About as warm as last year'
        : `${Math.abs(delta).toFixed(1)}°C ${delta > 0 ? 'warmer' : 'cooler'} than last year`
    facts.push({
      id: 'temp-vs-last-year',
      icon: 'thermometer',
      headline,
      detail: `Averaged ${nowTemp.toFixed(1)}°C over ${period}, against ${wasTemp.toFixed(1)}°C in the same stretch of ${prevEnd.getUTCFullYear()}.`,
    })
  }

  // Year on year: rainfall
  if (nowRain !== null && wasRain !== null) {
    let headline
    let detail
    if (wasRain < 1 && nowRain < 1) {
      headline = 'Dry both years'
      detail = `Barely any rain over ${period} in either year.`
    } else if (wasRain < 1) {
      headline = 'Much wetter than last year'
      detail = `${nowRain.toFixed(0)} mm over ${period}, against almost nothing a year ago.`
    } else {
      const change = ((nowRain - wasRain) / wasRain) * 100
      headline =
        Math.abs(change) < 5
          ? 'Rainfall close to last year'
          : `${Math.abs(change).toFixed(0)}% ${change > 0 ? 'more' : 'less'} rain than last year`
      detail = `${nowRain.toFixed(0)} mm over ${period}, against ${wasRain.toFixed(0)} mm in ${prevEnd.getUTCFullYear()}.`
    }
    facts.push({ id: 'rain-vs-last-year', icon: 'droplet', headline, detail })
  }

  // Where this month sits in the local rainfall year
  const monthly = climate.monthlyRainfall()
  if (monthly.size >= 12) {
    let annual = 0
    for (const v of monthly.values()) annual += v

    const ranked = Array.from(monthly.keys()).sort((a, b) => monthly.get(b) - monthly.get(a))
    const month = end.getUTCMonth() + 1
    const rank = ranked.indexOf(month) + 1

    let bestStart = 0
    let bestSum = -1
    for (let s = 0; s < 12; s += 1) {
      let sum = 0
      for (let i = 0; i < 4; i += 1) {
        sum += monthly.get(((s + i) % 12) + 1) ?? 0
      }
      if (sum > bestSum) {
        bestSum = sum
        bestStart = s
      }
    }
    const wetRun = [0, 1, 2, 3].map((i) => ((bestStart + i) % 12) + 1)
    const wetRunTotal = wetRun.reduce((acc, m) => acc + (monthly.get(m) ?? 0), 0)
    const share = annual > 0 ? wetRunTotal / annual : 0
    const inWetRun = wetRun.includes(month)
    const isMonsoon = share >= MONSOON_SHARE && wetRunTotal >= MONSOON_MIN_MM

    let headline
    if (annual < ARID_ANNUAL_MM) headline = 'Dry here all year round'
    else if (isMonsoon && inWetRun) headline = 'Monsoon season right now'
    else if (isMonsoon) headline = 'Outside the monsoon months'
    else if (rank <= 4) headline = 'One of the wettest months here'
    else if (rank >= 9) headline = 'One of the driest months here'
    else headline = 'A middling month for rain here'

    const wettest = MONTHS[ranked[0] - 1]
    const second = MONTHS[ranked[1] - 1]
    facts.push({
      id: 'season',
      icon: 'calendar',
      headline,
      detail:
        `${MONTHS[month - 1]} ranks ${rank} of 12 for rainfall, averaging ` +
        `${monthly.get(month).toFixed(0)} mm. The wettest months are ${wettest} and ${second}; ` +
        `${MONTHS_SHORT[wetRun[0] - 1]}–${MONTHS_SHORT[wetRun[wetRun.length - 1] - 1]} brings ` +
        `${(share * 100).toFixed(0)}% of the year's rain.`,
    })
  }

  // Today against the seasonal normal
  const normal = climate.normalMaxAround(today)
  if (normal !== null && todayMax !== null && todayMax !== undefined) {
    const delta = todayMax - normal
    const headline =
      Math.abs(delta) < 0.5
        ? 'Right on the seasonal normal'
        : `${Math.abs(delta).toFixed(1)}°C ${delta > 0 ? 'above' : 'below'} the seasonal normal`
    facts.push({
      id: 'vs-normal',
      icon: 'chart',
      headline,
      detail:
        `Today peaks at ${Number(todayMax).toFixed(0)}°C. The ${CLIMATOLOGY_YEARS}-year average ` +
        `for this point in ${MONTHS[today.getUTCMonth()]} is ${normal.toFixed(1)}°C.`,
    })
  }

  return facts
}
