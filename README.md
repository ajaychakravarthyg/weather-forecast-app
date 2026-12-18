# ⛅ Weather Dashboard

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0B7550?style=for-the-badge&logo=githubpages&logoColor=white)](https://ajaychakravarthyg.github.io/weather-forecast-app/)
[![CI](https://github.com/ajaychakravarthyg/weather-forecast-app/actions/workflows/ci.yml/badge.svg)](https://github.com/ajaychakravarthyg/weather-forecast-app/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/ajaychakravarthyg/weather-forecast-app/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ajaychakravarthyg/weather-forecast-app/actions/workflows/deploy-pages.yml)
[![Release](https://img.shields.io/github/v/release/ajaychakravarthyg/weather-forecast-app?color=1F5FD6)](https://github.com/ajaychakravarthyg/weather-forecast-app/releases)

> **Live URL:** **https://ajaychakravarthyg.github.io/weather-forecast-app/**

A modern, responsive **100% static** weather dashboard built with **React 19 + Vite 7**, powered directly by the [Open-Meteo API](https://open-meteo.com).

**Zero cost, zero backend, zero API keys, zero cold start.** Open-Meteo is free for non-commercial use, requires no authentication, and supports browser CORS out of the box — so the static bundle loads instantly on **GitHub Pages** and can also be run anywhere via the hardened, Trivy-scanned **Alpine Nginx** container published to GHCR.

---

## ✨ Features

| | Feature |
|---|---|
| 🔎 | **City search with disambiguation** — debounced dropdown of matches (e.g., London/England vs. London/Ontario vs. London/Kentucky) |
| 🌡️ | **Current conditions** — temperature, "feels like", condition + icon, humidity, wind (with compass direction), pressure, UV index, cloud cover, precipitation, gusts, visibility, sunrise/sunset |
| 📅 | **7-day forecast** — daily min/max, condition icons, chance of precipitation, and a mini range bar showing each day's span against the week |
| ⏱️ | **24-hour forecast** — scrollable hourly strip with per-hour icons, temperatures, and rain chance |
| 📈 | **Temperature chart** — Recharts area chart toggling between 7-day high/low and 24-hour temperature vs. "feels like", with crosshair tooltip and CVD-validated palette |
| 📍 | **Geolocation** — "Use my location" button using the browser Geolocation API, reverse-geocoded to a real place name |
| 🔄 | **Instant unit toggle** — °C/°F, km/h ⇄ mph, hPa ⇄ inHg, mm ⇄ in, converted client-side with zero refetching |
| 🕘 | **Search history & persistence** — recent cities as clickable chips; last location and unit choice persist in `localStorage` |
| 🌍 | **Local climate insights** — 5-year ERA5 historical analysis computed in-browser (year-on-year temperature & rain comparison, climatological monsoon/season classification, and today vs. seasonal normal) |
| ⚡ | **Client-side TTL cache** — forecasts cached 10 min, geocoding & ERA5 archive cached 24 h in memory |
| 🏞️ | **Optional photographic skies** — drop images into `frontend/public/sky/` and they load automatically with a fallback chain; otherwise renders the procedural canvas sky |

---

## 🧱 Tech Stack

- **Frontend:** React 19, Vite 7, Recharts 3, plain CSS (no runtime CSS-in-JS)
- **Data APIs:** [Open-Meteo](https://open-meteo.com) (Forecast, Geocoding, ERA5 Historical Archive) + [BigDataCloud](https://www.bigdatacloud.com/) reverse geocoding — zero keys required
- **Hosting:** **GitHub Pages** (`https://ajaychakravarthyg.github.io/weather-forecast-app/`), deployed automatically on pushes to `main` and published **GitHub Releases**
- **Containers & DevSecOps CI:** Hardened Alpine Nginx container (`prebuilt` target) + GitHub Actions pipeline with `npm audit`, **Trivy** CVE gating, **SARIF** Security tab upload, **CycloneDX SBOM** generation, and **GHCR** publishing

---

## 📂 Project Structure

```text
weather-forecast-app/
├── .github/workflows/
│   ├── ci.yml                  # Build bundle -> npm audit -> Nginx image -> Trivy -> SBOM -> GHCR
│   └── deploy-pages.yml        # Build & deploy static bundle to GitHub Pages (push + release)
├── frontend/
│   ├── src/
│   │   ├── api.js              # Direct Open-Meteo client, response mapper & TTL cache
│   │   ├── insights.js         # Client-side ERA5 climatology & seasonal fact engine
│   │   ├── weatherCodes.js     # WMO weather interpretation codes
│   │   ├── components/         # SearchBar, CurrentWeather, DailyForecast, HourlyForecast, TempChart, etc.
│   │   ├── utils/              # units.js, weather.js, storage.js, skyPhoto.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── Dockerfile              # Multi-stage: dev | build | prod | prebuilt (Alpine Nginx)
│   ├── nginx.conf              # Static SPA Nginx config with gzip, immutable asset cache & headers
│   ├── vite.config.js          # Subpath-safe base path & Recharts chunk splitting
│   └── package.json
├── docker-compose.yml          # Static Nginx container (:8080)
├── docker-compose.dev.yml      # Vite HMR dev container (:5173)
├── render.yaml                 # Optional Render Static Site Blueprint
├── DEPLOY.md                   # Deployment options walkthrough
└── README.md
```

---

## 🚀 Run Locally

**Prerequisite:** Node.js 20+ (or skip straight to [Run with Docker](#-run-with-docker)).

```bash
git clone https://github.com/ajaychakravarthyg/weather-forecast-app.git
cd weather-forecast-app/frontend
npm ci
npm run dev
```

Open **http://localhost:5173** — no `.env` file, no backend server, and no API keys needed.

### Production build & local preview

```bash
cd frontend
npm run build
npm run preview
```

---

## 🐳 Run with Docker

### Option 1 — Build & run with Docker Compose

```bash
docker compose up --build
```

Open **http://localhost:8080**. Stop with `Ctrl+C` then `docker compose down`.

### Option 2 — Pull the pre-scanned GHCR container image

CI publishes the scanned Alpine Nginx image on every push to `main` and `v*` release:

```bash
docker run --rm -p 8080:80 ghcr.io/ajaychakravarthyg/weather-forecast-app-frontend:latest
```

### Option 3 — Live-reload dev container (HMR)

```bash
docker compose -f docker-compose.dev.yml up --build
# http://localhost:5173
```

---

## 🔁 CI/CD & Release Deployment

Two GitHub Actions workflows keep deployment and container security automated:

### 1. GitHub Pages Deployment (`.github/workflows/deploy-pages.yml`)
- **Triggers:** Every **GitHub Release** (`release: published`), every push to `main`, or manual `workflow_dispatch`
- Builds the static bundle with `VITE_BASE_PATH=/weather-forecast-app/`
- Uploads the Pages artifact and deploys directly to **https://ajaychakravarthyg.github.io/weather-forecast-app/**

To ship a new release:
```bash
gh release create v1.1.0 --title "v1.1.0" --generate-notes
```

### 2. DevSecOps Container Pipeline (`.github/workflows/ci.yml`)
- **Triggers:** Push to `main` / `v*` tags, pull requests, and weekly scheduled CVE rescans (`cron: '17 4 * * 1'`)

```text
build-frontend ─┐
                ├─► image (Nginx prebuilt -> Trivy CVE gate + SARIF -> CycloneDX SBOM -> GHCR)
audit-deps     ─┘
```

- **Build once:** `frontend/dist` is built once, audited (`npm audit --omit=dev --audit-level=high`), and passed into the Dockerfile's `prebuilt` target so the tested bundle is byte-for-byte what ships.
- **Scan before push:** The Nginx image is built locally (`load: true, push: false`), scanned with pinned `aquasec/trivy:0.74.0`, uploads **SARIF** to the repository's **Security** tab, generates a **CycloneDX SBOM** artifact (retained 30 days), and fails on any fixable `CRITICAL` or `HIGH` CVE (`--ignore-unfixed`) before tagging and pushing the exact scanned image to **GHCR**.
- **Patched base image:** The runtime stage runs `apk upgrade --no-cache` on `nginx:1.27-alpine` so stale OS packages don't introduce fixable CVEs.

### Reproduce the CI security gate locally

```bash
cd frontend && npm ci && npm run build
docker build --target prebuilt -t weather-frontend .
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  aquasec/trivy:0.74.0 image --scanners vuln \
  --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1 weather-frontend
```

See **[DEPLOY.md](DEPLOY.md)** for alternative hosting options (Vercel, Render Blueprint, or Docker).

---

## 📄 License & Credits

- **License:** MIT
- **Data:** [Open-Meteo](https://open-meteo.com) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) & [BigDataCloud](https://www.bigdatacloud.com/) key-less reverse geocoding.
