# BudgetBlade Reports — atajos de desarrollo y despliegue.
#
#   make help        lista los comandos disponibles
#   make dev         levanta el stack de desarrollo (con recarga en caliente)
#   make prod        levanta el stack de producción
#
# Los targets de producción usan `docker-compose.prod.yml`, que publica la
# API y la base de datos sólo en 127.0.0.1 (el proxy inverso vive en el host).
# El proxy de /api corre dentro del frontend (frontend/src/hooks.server.js).
# Ver deploy/README.md.

SHELL := /bin/bash
.DEFAULT_GOAL := help

DEV_COMPOSE  := docker compose

BACKEND  := backend
FRONTEND := frontend

# Host vars overridable: `make prod FRONTEND_PORT=8080`
FRONTEND_PORT ?= 8081
BACKEND_PROXY_PORT ?= 3001

# Pass Make variables through the shell so they take precedence over Compose's
# .env/default values and `make prod FRONTEND_PORT=...` works as documented.
PROD_COMPOSE := FRONTEND_PORT=$(FRONTEND_PORT) BACKEND_PROXY_PORT=$(BACKEND_PROXY_PORT) docker compose -f docker-compose.prod.yml

# Test database. Inside the container `localhost` is the container itself, so
# the host's Postgres is reached through `host.docker.internal` (mapped by the
# `extra_hosts` entry in docker-compose.yml). Override to point elsewhere:
#   make test-backend TEST_DATABASE_URL=postgres://user:pass@host:5432/db
TEST_DATABASE_URL ?= postgres://laravel:secret@host.docker.internal:35432/budgetblade_test

.PHONY: help
help: ## Muestra esta ayuda
	@echo "BudgetBlade Reports"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'
	@echo ""
	@echo "Variables: FRONTEND_PORT=$(FRONTEND_PORT) BACKEND_PROXY_PORT=$(BACKEND_PROXY_PORT)"

# ---------------------------------------------------------------------------
# Desarrollo
# ---------------------------------------------------------------------------

.PHONY: dev
dev: ## Levanta el stack de desarrollo en primer plano (hot reload, Ctrl+C para salir)
	$(DEV_COMPOSE) up --build

.PHONY: dev-start
dev-start: ## Levanta el stack de desarrollo en segundo plano
	$(DEV_COMPOSE) up -d --build

.PHONY: dev-logs
dev-logs: ## Muestra los logs del stack de desarrollo
	$(DEV_COMPOSE) logs -f

.PHONY: dev-down
dev-down: ## Detiene el stack de desarrollo (conserva los datos)
	$(DEV_COMPOSE) down

.PHONY: dev-restart
dev-restart: ## Reinicia los servicios de desarrollo
	$(DEV_COMPOSE) restart

.PHONY: dev-ps
dev-ps: ## Muestra el estado de los contenedores de desarrollo
	$(DEV_COMPOSE) ps

# ---------------------------------------------------------------------------
# Producción
# ---------------------------------------------------------------------------

.PHONY: prod
prod: ## Levanta el stack de producción (build + start)
	$(PROD_COMPOSE) up -d --build

.PHONY: prod-up
prod-up: ## Levanta el stack de producción sin reconstruir
	$(PROD_COMPOSE) up -d

.PHONY: prod-build
prod-build: ## Reconstruye las imágenes de producción
	$(PROD_COMPOSE) build

.PHONY: prod-logs
prod-logs: ## Muestra los logs del stack de producción
	$(PROD_COMPOSE) logs -f

.PHONY: prod-down
prod-down: ## Detiene el stack de producción (conserva los datos)
	$(PROD_COMPOSE) down

.PHONY: prod-restart
prod-restart: ## Reinicia los servicios de producción
	$(PROD_COMPOSE) restart

.PHONY: prod-ps
prod-ps: ## Muestra el estado de los contenedores de producción
	$(PROD_COMPOSE) ps

.PHONY: prod-pull
prod-pull: ## Descarga las imágenes de producción desde el registry
	$(PROD_COMPOSE) pull

.PHONY: deploy
deploy: prod ## Alias de `make prod`

# ---------------------------------------------------------------------------
# Datos
# ---------------------------------------------------------------------------

.PHONY: seed
seed: ## Carga datos de demo (BORRA los datos de negocio del usuario demo)
	@read -p "Esto borra los datos de negocio del usuario demo. ¿Continuar? [y/N] " a; \
	[ "$$a" = "y" ] || [ "$$a" = "Y" ] || { echo "Cancelado."; exit 1; }
	$(PROD_COMPOSE) exec backend npm run seed:demo

.PHONY: seed-dev
seed-dev: ## Carga datos de demo en el stack de desarrollo
	$(DEV_COMPOSE) exec backend npm run seed:demo

.PHONY: psql
psql: ## Abre una consola psql contra la base de datos de producción
	$(PROD_COMPOSE) exec postgres psql -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-budgetblade}

.PHONY: backup
backup: ## Descarga un backup SQL de la base de datos de producción
	@mkdir -p backups
	$(PROD_COMPOSE) exec -T postgres pg_dump --clean --if-exists \
		-U $${POSTGRES_USER:-postgres} $${POSTGRES_DB:-budgetblade} \
		| gzip > backups/backup-$$(date +%Y%m%d-%H%M%S).sql.gz
	@echo "Backup escrito en backups/"

.PHONY: restore
restore: ## Restaura un backup SQL (make restore FILE=backups/xxx.sql.gz)
	@test -n "$(FILE)" || { echo "Uso: make restore FILE=backups/backup-....sql.gz"; exit 1; }
	@read -p "Esto reemplaza los datos actuales por los del backup. ¿Continuar? [y/N] " a; \
	[ "$$a" = "y" ] || [ "$$a" = "Y" ] || { echo "Cancelado."; exit 1; }
	@gzip -dc "$(FILE)" | $(PROD_COMPOSE) exec -T postgres \
		psql -v ON_ERROR_STOP=0 -U $${POSTGRES_USER:-postgres} -d $${POSTGRES_DB:-budgetblade}
	@echo "Backup restaurado."

# ---------------------------------------------------------------------------
# Tests y lint (dentro de los contenedores, con las dependencias ya instaladas)
# ---------------------------------------------------------------------------

.PHONY: test
test: test-backend test-frontend ## Corre todos los tests

.PHONY: test-backend
test-backend: ## Corre los tests del backend
	$(DEV_COMPOSE) exec -e TEST_DATABASE_URL=$(TEST_DATABASE_URL) backend npm test

.PHONY: test-frontend
test-frontend: ## Corre los tests del frontend
	$(DEV_COMPOSE) exec frontend npm test

.PHONY: lint
lint: ## Corre el linter del backend
	$(DEV_COMPOSE) exec backend npm run lint

.PHONY: build
build: ## Compila el frontend (bundle de producción)
	$(DEV_COMPOSE) exec frontend npm run build

# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------

.PHONY: env
env: ## Crea .env a partir de .env.example si no existe
	@test -f .env || { cp .env.example .env; echo ".env creado (editá las credenciales)"; }

.PHONY: status
status: ## Muestra el estado de ambos stacks
	@echo "── Desarrollo ──"
	@$(DEV_COMPOSE) ps 2>/dev/null || true
	@echo ""
	@echo "── Producción ──"
	@$(PROD_COMPOSE) ps 2>/dev/null || true

.PHONY: clean
clean: ## Elimina imágenes de Docker sin tocar los volúmenes de datos
	docker image prune -f
	@echo "Imágenes sin usar eliminadas (los datos de Postgres no se tocaron)."

.PHONY: clean-all
clean-all: ## Elimina contenedores, imágenes y volúmenes (PIDE CONFIRMACIÓN, borra los datos)
	@read -p "Esto borra los contenedores, las imágenes y la base de datos. ¿Continuar? [y/N] " a; \
	[ "$$a" = "y" ] || [ "$$a" = "Y" ] || { echo "Cancelado."; exit 1; }
	$(PROD_COMPOSE) down -v --remove-orphans
	$(DEV_COMPOSE) down -v --remove-orphans
	docker image prune -af
