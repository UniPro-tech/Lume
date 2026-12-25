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
COPY nodecg/dashboard ${BUNDLE_DIR}/dashboard

RUN mkdir -p cfg db logs assets node_modules \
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
CMD ["sh", "-c", "pnpm db:migrate && pnpm dev --host 0.0.0.0"]