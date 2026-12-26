FROM node:24-bookworm-slim AS node

FROM node AS pnpm
COPY --from=ghcr.io/pnpm/pnpm:12.30.1 /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done \
    && mkdir /app && chown node:node /app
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
