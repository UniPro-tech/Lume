DEV_ENV := $(if $(wildcard .env.dev),.env.dev,.env)
DEV_PROJECT ?= lume-dev
DEV := docker compose -p $(DEV_PROJECT) --env-file $(DEV_ENV) -f compose.dev.yaml
PROD := docker compose -f compose.prod.yaml

.PHONY: dev dev-watch dev-down dev-logs e2e prod prod-pull prod-down prod-logs

dev: $(DEV_ENV)
	$(DEV) up --build --wait

dev-watch: $(DEV_ENV)
	$(DEV) up --build --watch

dev-down:
	$(DEV) down

dev-logs:
	$(DEV) logs -f app nodecg

e2e: $(DEV_ENV)
	$(DEV) -f compose.test.yaml run --build --rm e2e

prod:
	$(PROD) up --build --wait

prod-pull:
	docker compose -f compose.yaml up --pull always --wait

prod-down:
	$(PROD) down

prod-logs:
	$(PROD) logs -f app nodecg

.env:
	docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR):/app" -w /app node:24-bookworm-slim node scripts/init-env.mjs
