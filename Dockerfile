FROM node:24-bookworm-slim AS node

FROM node AS nodecg
ARG RES_OPTIONS
WORKDIR /opt/nodecg
RUN npm install --no-audit --no-fund --omit=dev --no-save nodecg@2.8.2
WORKDIR /opt/nodecg/node_modules/nodecg
RUN mkdir -p cfg bundles/lume db logs assets node_modules \
    && ln -s ../../soundjs node_modules/soundjs \
    && chown -R node:node db logs assets
USER node
CMD ["node", "index.js"]

FROM mcr.microsoft.com/playwright:v1.66.1-noble AS e2e
COPY --from=node /usr/local/bin/node /usr/local/bin/node
USER ubuntu
WORKDIR /app
CMD ["node", "node_modules/@playwright/test/cli.js", "test"]

FROM node AS app
ARG RES_OPTIONS
RUN npm install --global pnpm@10.34.10 && mkdir /app && chown node:node /app
WORKDIR /app
USER node
COPY --chown=node:node package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
CMD ["sh", "-c", "pnpm install --frozen-lockfile && pnpm db:migrate && pnpm dev --host 0.0.0.0"]
