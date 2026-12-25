.PHONY: dev prod prod-pull e2e

dev: .env
	docker compose -f compose.dev.yaml up --build --wait

prod:
	docker compose -f compose.prod.yaml up --build --wait

prod-pull:
	docker compose up --pull always --wait

e2e: .env
	docker compose -f compose.dev.yaml -f compose.test.yaml run --build --rm e2e

.env:
	docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR):/app" -w /app node:24-bookworm-slim node scripts/init-env.mjs
