FROM node:24-bookworm-slim AS node

FROM node AS nodecg
ARG RES_OPTIONS

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        python3 \
        make \
        g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/nodecg
RUN npm install --no-audit --no-fund --omit=dev --no-save nodecg@2.8.2

WORKDIR /opt/nodecg/node_modules/nodecg
ENV BUNDLE_DIR=/opt/nodecg/node_modules/nodecg/bundles/lume

COPY package.json ${BUNDLE_DIR}/
COPY nodecg/extension.js ${BUNDLE_DIR}/
COPY nodecg/graphics ${BUNDLE_DIR}/graphics

RUN mkdir -p cfg db logs assets node_modules \
    && ln -s ../../soundjs node_modules/soundjs \
    && chown -R node:node db logs assets

USER node
CMD ["node", "index.js"]

FROM node AS pnpm
ARG RES_OPTIONS
RUN npm install --global pnpm@12.30.1 && mkdir /app && chown node:node /app
WORKDIR /app
USER node
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s \
    CMD node -e "fetch('http://127.0.0.1:5173/login', {headers:{accept:'text/html'}}).then(r => process.exit(r.ok ? 0 : 1))"

FROM pnpm AS dependencies
RUN --mount=type=cache,target=/pnpm/store,uid=1000,gid=1000 \
    CI=true pnpm install --frozen-lockfile --store-dir=/pnpm/store

FROM dependencies AS dev
COPY --chown=node:node . .
CMD ["sh", "-c", "pnpm db:migrate && exec pnpm dev --host 0.0.0.0"]

FROM mcr.microsoft.com/playwright:v1.66.1-noble AS e2e
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
RUN chown ubuntu:ubuntu /app
COPY --from=dependencies --chown=ubuntu:ubuntu /app/node_modules/ node_modules/
COPY --chown=ubuntu:ubuntu . .
USER ubuntu
CMD ["node", "node_modules/@playwright/test/cli.js", "test"]

FROM dependencies AS build
COPY --chown=node:node vite.config.ts tsconfig.json ./
COPY --chown=node:node public/ public/
COPY --chown=node:node src/ src/
RUN pnpm build

FROM pnpm AS app
ENV NODE_ENV=production
RUN --mount=type=cache,target=/pnpm/store,uid=1000,gid=1000 \
    CI=true pnpm install --prod --frozen-lockfile --store-dir=/pnpm/store
COPY --from=build /app/dist/ dist/
COPY drizzle/ drizzle/
COPY drizzle.config.ts ./
COPY scripts/start.mjs scripts/host.ts scripts/
COPY src/server/ src/server/
COPY src/model.ts src/calendar.ts src/
CMD ["sh", "-c", "pnpm db:migrate && exec node scripts/start.mjs"]
