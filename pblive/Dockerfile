# Press Box Live in one container (see README.md). Built from the repo root:
#   docker build -f pblive/Dockerfile -t press-box-live .
# Each app is built in its own stage, exactly as its own Dockerfile does
# (npm ci from its package-lock.json, then npm run build); the last stage holds
# only the built files, NHL Live's API server and pblive/server.mjs.

ARG NODE=node:24.22.3-alpine3.24

FROM ${NODE} AS hub
WORKDIR /b
COPY hub/hub-dashboard/package*.json ./
RUN npm ci
COPY hub/hub-dashboard/ ./
RUN npm run build

FROM ${NODE} AS nfl
WORKDIR /b
COPY nfl/nfl-dashboard/package*.json ./
RUN npm ci
COPY nfl/nfl-dashboard/ ./
RUN npm run build

FROM ${NODE} AS ncaaf
WORKDIR /b
COPY ncaaf/ncaaf-dashboard/package*.json ./
RUN npm ci
COPY ncaaf/ncaaf-dashboard/ ./
RUN npm run build

FROM ${NODE} AS nba
WORKDIR /b
COPY nba/nba-dashboard/package*.json ./
RUN npm ci
COPY nba/nba-dashboard/ ./
RUN npm run build

FROM ${NODE} AS golf
WORKDIR /b
COPY pga/pga-dashboard/package*.json ./
RUN npm ci
COPY pga/pga-dashboard/ ./
RUN npm run build

FROM ${NODE} AS soccer
WORKDIR /b
COPY soccer/pitch-live/package*.json ./
RUN npm ci
COPY soccer/pitch-live/ ./
RUN npm run build

FROM ${NODE} AS mlb
WORKDIR /b
COPY mlb/mlb-dashboard/package*.json ./
RUN npm ci
COPY mlb/mlb-dashboard/ ./
RUN npm run build

FROM ${NODE} AS nhl
WORKDIR /b
COPY nhl/nhl-dashboard/package*.json ./
RUN npm ci
COPY nhl/nhl-dashboard/index.html nhl/nhl-dashboard/vite.config.js ./
COPY nhl/nhl-dashboard/src ./src
# The Zamboni (one pair per team) and Stanley Cup images; Vite copies public/ into dist/.
COPY nhl/nhl-dashboard/public ./public
RUN npm run build

# NHL Live's API server (Express), its packages only.
FROM ${NODE} AS nhlapi
WORKDIR /b
COPY nhl/nhl-dashboard/api/package.json nhl/nhl-dashboard/api/package-lock.json ./
RUN npm ci --omit=dev

FROM ${NODE}
# Alpine's latest security fixes, and no package managers: the server never runs
# npm, npx, corepack or yarn, and they carry their own vulnerable dependencies.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules /opt/yarn* \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production PORT=8080
WORKDIR /srv
COPY --from=hub    /b/dist ./www/
COPY --from=nfl    /b/dist ./www/nfl/
COPY --from=ncaaf  /b/dist ./www/ncaaf/
COPY --from=nba    /b/dist ./www/nba/
COPY --from=golf   /b/dist ./www/golf/
COPY --from=soccer /b/dist ./www/soccer/
COPY --from=mlb    /b/dist ./www/mlb/
COPY --from=nhl    /b/dist ./www/nhl/
COPY --from=nhlapi /b/node_modules /app/node_modules
COPY nhl/nhl-dashboard/api/server.js /app/server.js
COPY pblive/server.mjs ./server.mjs
# NHL's AI cache (a volume can keep it across restarts); runs as the image's non-root user.
RUN mkdir -p /app/cache && chown node:node /app/cache
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["node", "server.mjs"]
