.PHONY: prod-pull e2e env

prod-pull:
	docker compose up --pull always --wait

e2e: .env
	docker compose -f compose.yaml -f compose.test.yaml run --build --rm e2e

env: .env

.env:
	docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR):/app" -w /app node:24-bookworm-slim node scripts/init-env.mjs
