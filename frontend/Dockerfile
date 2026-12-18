# ---------------------------------------------------------------------------- #
# Static React (Vite) Weather Dashboard
#
# Targets:
#   dev      — Vite dev server with HMR (docker-compose.dev.yml)
#   prod     — default; builds the static bundle and serves it from nginx
#   prebuilt — CI path; packages an already-built dist/ artifact into nginx
# ---------------------------------------------------------------------------- #

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime
RUN apk upgrade --no-cache
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget --quiet --spider --tries=1 http://127.0.0.1/ || exit 1

FROM runtime AS prod
COPY --from=build /app/dist /usr/share/nginx/html

FROM runtime AS prebuilt
COPY dist /usr/share/nginx/html
