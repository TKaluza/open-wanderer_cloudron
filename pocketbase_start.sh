#!/bin/bash
set -eu

MEILI_HEALTH_URL="${MEILI_HEALTH_URL:-http://127.0.0.1:7700/health}"

for i in {1..120}; do
    if curl -fsS "${MEILI_HEALTH_URL}" >/dev/null; then
        echo "[cloudron] Meilisearch is ready"
        exec /app/code/db/pocketbase serve --http=0.0.0.0:8090 --dir=/app/data/pb_data
    fi
    sleep 1
done

echo "[cloudron] Meilisearch did not become ready at ${MEILI_HEALTH_URL}" >&2
exit 1
