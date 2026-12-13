# syntax=docker/dockerfile:1
# Restock web. Multi-stage: Node builds the static files, nginx serves them and forwards /api to the API.

FROM node:24-alpine AS build
WORKDIR /app

# Dependencies first: this layer is cached until package-lock.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Type-checks, then bundles into /app/dist. VITE_API_BASE_URL stays unset: the API is reached on
# the same origin through nginx, as in development through the Vite proxy.
RUN npm run build

# The unprivileged image runs nginx as a non-root user, listening on 8080.
FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
# Where nginx forwards /api and /health. The default fits a container on the API's compose
# network, where the API is reachable as "api"; override it for any other setup.
ENV API_UPSTREAM=http://api:8080 STORAGE_UPSTREAM=http://rustfs:9000
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
