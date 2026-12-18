# Deploying to the internet

This is a **100% static React (Vite) app** — no backend server, no database, no API keys, and zero cold-start latency.

## Option 1 — GitHub Pages (Active)

Pushes to `main` and published **GitHub Releases** automatically build and deploy the static bundle via `.github/workflows/deploy-pages.yml`:

- **Live URL:** https://ajaychakravarthyg.github.io/weather-forecast-app/

## Option 2 — Vercel

1. Go to **[vercel.com](https://vercel.com)** → **Add New** → **Project** → import this repo.
2. Set:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Click **Deploy**. No environment variables required.

## Option 2 — Render Static Site (Blueprint)

`render.yaml` is included in the repo root:
1. Go to **[render.com](https://render.com)** → **New +** → **Blueprint** → select this repo → **Apply**.

## Option 3 — Docker / GHCR Container

CI builds, Trivy-scans, and publishes the static Nginx image to GitHub Container Registry on every push to `main`:

```bash
docker run -p 8080:80 ghcr.io/ajaychakravarthyg/weather-forecast-app-frontend:latest
```

Or build locally with Docker Compose:

```bash
docker compose up --build
# http://localhost:8080
```
