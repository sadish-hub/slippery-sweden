# slippery-sweden — local setup and run
# Portable Make (macOS BSD/GNU). Default target: make help
#
# Start recipes source .env when present. Nest ConfigModule reads .env after
# NestFactory.create, but src/main.ts validates config before that, so the
# process environment must already include GOOGLE_API_KEY for a normal boot.

.DEFAULT_GOAL := help

PORT ?= 3000
HOST ?= 127.0.0.1
BASE_URL ?= http://$(HOST):$(PORT)

.PHONY: help setup install build start start-dev test test-cov lint evals health docker-up docker-down clean clean-all

help:
	@echo "slippery-sweden"
	@echo ""
	@echo "  make setup        npm ci (or npm install) and copy .env.example -> .env if missing"
	@echo "  make install      Install dependencies"
	@echo "  make build        Compile TypeScript (npm run build)"
	@echo "  make start        Build if needed, then npm start (loads .env)"
	@echo "  make start-dev    npm run start:dev (loads .env)"
	@echo "  make test         npm test"
	@echo "  make test-cov     npm run test:cov"
	@echo "  make lint         npm run lint"
	@echo "  make evals        Live Mastra agent and judges (billable; requires GOOGLE_API_KEY)"
	@echo "  make health       GET $(BASE_URL)/health"
	@echo "  make docker-up    docker compose up -d --build"
	@echo "  make docker-down  docker compose down"
	@echo "  make clean        Remove dist/ and coverage/ (keeps node_modules)"
	@echo "  make clean-all    clean plus node_modules"
	@echo ""
	@echo "Requires .env (see .env.example). Do not commit .env."

setup: install
	@if [ ! -f .env ]; then \
		cp .env.example .env; \
		echo "Created .env from .env.example — edit GOOGLE_API_KEY before make start"; \
	else \
		echo ".env already exists; leaving it unchanged"; \
	fi

install:
	@if [ -f package-lock.json ]; then npm ci; else npm install; fi

build:
	npm run build

start: build
	@set -e; \
	if [ -f .env ]; then set -a; . ./.env; set +a; fi; \
	npm start

start-dev:
	@set -e; \
	if [ -f .env ]; then set -a; . ./.env; set +a; fi; \
	npm run start:dev

test:
	npm test

test-cov:
	npm run test:cov

lint:
	npm run lint

evals:
	npm run evals

health:
	@set -e; \
	if [ -f .env ]; then set -a; . ./.env; set +a; fi; \
	port="$${PORT:-$(PORT)}"; \
	curl -fsS "http://$(HOST):$$port/health"; \
	echo

docker-up:
	docker compose up -d --build

docker-down:
	docker compose down

clean:
	rm -rf dist coverage .vitest

clean-all: clean
	rm -rf node_modules
