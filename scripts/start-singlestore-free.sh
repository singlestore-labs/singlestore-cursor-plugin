#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="${SINGLESTORE_FREE_CONTAINER:-singlestore-free-dev}"
IMAGE="${SINGLESTORE_FREE_IMAGE:-ghcr.io/singlestore-labs/singlestoredb-dev:latest}"
HOST_PORT="${SINGLESTORE_FREE_PORT:-3306}"
CREDS_FILE="${SINGLESTORE_FREE_CREDS_FILE:-${HOME}/.singlestore-free-dev.env}"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--stop] [--rm]

  Start SingleStore Free in Docker for local development (Alpha helper).

  Environment:
    SINGLESTORE_FREE_CONTAINER  Docker container name (default: singlestore-free-dev)
    SINGLESTORE_FREE_IMAGE      Image reference (default: ghcr.io/singlestore-labs/singlestoredb-dev:latest)
    SINGLESTORE_FREE_PORT       Host port mapped to 3306 (default: 3306)
    SINGLESTORE_FREE_CREDS_FILE Where to write connection hints (default: ~/.singlestore-free-dev.env)

  --stop   Stop the container
  --rm     Remove the container (implies stop)
EOF
}

require_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "Error: docker is not installed or not on PATH." >&2
    exit 1
  fi
  if ! docker info >/dev/null 2>&1; then
    echo "Error: Docker daemon is not running." >&2
    exit 1
  fi
}

stop_container() {
  require_docker
  if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
    docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
    echo "Stopped container: $CONTAINER_NAME"
  fi
}

remove_container() {
  stop_container
  if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
    docker rm "$CONTAINER_NAME" >/dev/null 2>&1 || true
    echo "Removed container: $CONTAINER_NAME"
  fi
}

start_container() {
  require_docker

  if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
    echo "Container already running: $CONTAINER_NAME"
  else
    if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
      docker start "$CONTAINER_NAME" >/dev/null
      echo "Started existing container: $CONTAINER_NAME"
    else
      echo "Pulling image: $IMAGE"
      docker pull "$IMAGE"
      docker run -d \
        --name "$CONTAINER_NAME" \
        -p "127.0.0.1:${HOST_PORT}:3306" \
        -e ROOT_PASSWORD="${SINGLESTORE_ROOT_PASSWORD:-singlestore}" \
        "$IMAGE" >/dev/null
      echo "Created container: $CONTAINER_NAME"
    fi
  fi

  # A reused container keeps the port and password it was created with, so read them back.
  local binding actual_port root_password
  binding="$(docker port "$CONTAINER_NAME" 3306/tcp 2>/dev/null | head -n 1 || true)"
  actual_port="${binding##*:}"
  actual_port="${actual_port:-$HOST_PORT}"
  root_password="$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$CONTAINER_NAME" |
    sed -n 's/^ROOT_PASSWORD=//p' | head -n 1 || true)"

  if [[ "$binding" == 0.0.0.0:* || "$binding" == "[::]:"* ]]; then
    echo "Warning: ${CONTAINER_NAME} is reachable from other machines (${binding})." >&2
    echo "         Recreate it with --rm and re-run to bind to 127.0.0.1 only." >&2
  fi

  mkdir -p "$(dirname "$CREDS_FILE")"
  (
    umask 077
    cat >"$CREDS_FILE" <<ENV
# SingleStore Free local dev (do not commit)
SINGLESTORE_HOST=127.0.0.1
SINGLESTORE_PORT=${actual_port}
SINGLESTORE_USER=root
SINGLESTORE_PASSWORD=${root_password}
ENV
  )
  chmod 600 "$CREDS_FILE" 2>/dev/null || true

  cat <<OUT

SingleStore Free is running locally.

  Host:     127.0.0.1
  Port:     ${actual_port}
  User:     root
  Password: (stored in ${CREDS_FILE})

Connection hints saved to: ${CREDS_FILE}

Next: use hosted Helios MCP for cloud clusters, or configure MCP stdio fallback
for local TCP once DB-credential mode is available (MCP R3).

OUT
}

ACTION="start"
for arg in "$@"; do
  case "$arg" in
    --stop)
      ACTION="stop"
      ;;
    --rm)
      ACTION="rm"
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      usage >&2
      exit 1
      ;;
  esac
done

case "$ACTION" in
  start) start_container ;;
  stop) stop_container ;;
  rm) remove_container ;;
esac
