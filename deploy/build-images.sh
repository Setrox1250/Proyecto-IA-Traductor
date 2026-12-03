#!/usr/bin/env bash
# Construye las imágenes reproducibles de la aplicación para entrega o despliegue.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
IMAGE_TAG="${IMAGE_TAG:-deployment-candidate}"

echo "Construyendo hilo-frontend:${IMAGE_TAG}"
docker build \
  --tag "hilo-frontend:${IMAGE_TAG}" \
  --file "$PROJECT_ROOT/deploy/frontend/Dockerfile" \
  "$PROJECT_ROOT/deploy/frontend"

echo "Construyendo hilo-backend:${IMAGE_TAG}"
docker build \
  --tag "hilo-backend:${IMAGE_TAG}" \
  --file "$PROJECT_ROOT/deploy/backend/Dockerfile" \
  "$PROJECT_ROOT"

echo
echo "Imágenes creadas:"
docker image inspect \
  "hilo-frontend:${IMAGE_TAG}" \
  "hilo-backend:${IMAGE_TAG}" \
  --format '{{.RepoTags}}  {{.Id}}  {{.Size}}'
echo
echo "Para usar estas imágenes:"
echo "  cd deploy"
echo "  IMAGE_TAG=${IMAGE_TAG} docker compose up"
