FROM mcr.microsoft.com/playwright:v1.66.1-noble AS e2e
USER ubuntu
WORKDIR /app
CMD ["node", "node_modules/@playwright/test/cli.js", "test"]

FROM node:24-bookworm-slim AS app
COPY --from=ghcr.io/pnpm/pnpm:12-alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
RUN mkdir /app
WORKDIR /app
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --store-dir /var/cache/pnpm --frozen-lockfile
RUN chown -R node:node /app
USER node
COPY --chown=node:node . .
RUN pnpm build
CMD ["sh", "-c", "pnpm db:migrate && pnpm start --host 0.0.0.0"]
#CMD ["sh", "-c", "pnpm db:migrate && pnpm start --host 0.0.0.0"]