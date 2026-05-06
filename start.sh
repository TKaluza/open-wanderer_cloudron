#!/bin/bash
set -eu

mkdir -p /app/data/pb_data /app/data/uploads /app/data/meili_data /app/data/meili_dumps /app/data/meili_snapshots

[[ -f /app/data/.meili_key ]] || openssl rand -hex 32 > /app/data/.meili_key
[[ -f /app/data/.pb_key ]] || openssl rand -hex 16 > /app/data/.pb_key
[[ -f /app/data/.pb_setup_password ]] || openssl rand -hex 32 > /app/data/.pb_setup_password

export MEILI_MASTER_KEY="$(cat /app/data/.meili_key)"
export POCKETBASE_ENCRYPTION_KEY="$(cat /app/data/.pb_key)"
export MEILI_URL="http://127.0.0.1:7700"
export ORIGIN="${ORIGIN:-${CLOUDRON_APP_ORIGIN}}"
export PUBLIC_POCKETBASE_URL="${PUBLIC_POCKETBASE_URL:-https://${POCKETBASE_DOMAIN}}"
export PUBLIC_DISABLE_SIGNUP="${PUBLIC_DISABLE_SIGNUP:-true}"
export WANDERER_OIDC_ONLY="${WANDERER_OIDC_ONLY:-true}"
export WANDERER_DEFAULT_MAP_STYLE="${WANDERER_DEFAULT_MAP_STYLE:-OpenHikingMap}"
export POCKETBASE_ADMIN_EMAIL="${POCKETBASE_ADMIN_EMAIL:-admin@cloudron.local}"
export POCKETBASE_ADMIN_PASSWORD="${POCKETBASE_ADMIN_PASSWORD:-changeme123}"
export POCKETBASE_SETUP_EMAIL="${POCKETBASE_SETUP_EMAIL:-cloudron-setup@cloudron.local}"
export POCKETBASE_SETUP_PASSWORD="$(cat /app/data/.pb_setup_password)"

if [[ -f /app/code/CloudronManifest.json ]]; then
    version="$(node -e 'console.log(require("/app/code/CloudronManifest.json").version)' 2>/dev/null || true)"
    [[ -z "${version}" ]] || echo "[cloudron] package version ${version}"
fi

export POCKETBASE_SMTP_ENABLED="${POCKETBASE_SMTP_ENABLED:-false}"
export POCKETBASE_SMTP_HOST="${POCKETBASE_SMTP_HOST:-}"
export POCKETBASE_SMTP_PORT="${POCKETBASE_SMTP_PORT:-25}"
export POCKETBASE_SMTP_USERNAME="${POCKETBASE_SMTP_USERNAME:-}"
export POCKETBASE_SMTP_PASSWORD="${POCKETBASE_SMTP_PASSWORD:-}"
export POCKETBASE_SMTP_SENDER_ADDRESS="${POCKETBASE_SMTP_SENDER_ADDRESS:-}"
export POCKETBASE_SMTP_SENDER_NAME="${POCKETBASE_SMTP_SENDER_NAME:-wanderer}"
export POCKETBASE_SMTP_AUTH_METHOD="${POCKETBASE_SMTP_AUTH_METHOD:-}"
export POCKETBASE_SMTP_TLS="${POCKETBASE_SMTP_TLS:-false}"

if [[ -n "${CLOUDRON_MAIL_SMTP_SERVER:-}" ]]; then
    export POCKETBASE_SMTP_ENABLED="true"
    export POCKETBASE_SMTP_HOST="${CLOUDRON_MAIL_SMTP_SERVER}"
    export POCKETBASE_SMTP_PORT="${CLOUDRON_MAIL_SMTP_PORT}"
    export POCKETBASE_SMTP_USERNAME="${CLOUDRON_MAIL_SMTP_USERNAME}"
    export POCKETBASE_SMTP_PASSWORD="${CLOUDRON_MAIL_SMTP_PASSWORD}"
    export POCKETBASE_SMTP_SENDER_ADDRESS="${CLOUDRON_MAIL_FROM}"
    export POCKETBASE_SMTP_SENDER_NAME="${CLOUDRON_MAIL_FROM_DISPLAY_NAME:-wanderer}"
    export POCKETBASE_SMTP_AUTH_METHOD="${POCKETBASE_SMTP_AUTH_METHOD:-LOGIN}"
    export POCKETBASE_SMTP_TLS="false"
fi

if [[ ! -f /app/data/.pocketbase_admin_initialized ]]; then
    /app/code/db/pocketbase --dir /app/data/pb_data superuser upsert "${POCKETBASE_ADMIN_EMAIL}" "${POCKETBASE_ADMIN_PASSWORD}"
    echo "[cloudron] ensured initial PocketBase superuser ${POCKETBASE_ADMIN_EMAIL}"
    touch /app/data/.pocketbase_admin_initialized
fi

/app/code/db/pocketbase --dir /app/data/pb_data superuser upsert "${POCKETBASE_SETUP_EMAIL}" "${POCKETBASE_SETUP_PASSWORD}"
echo "[cloudron] ensured temporary PocketBase setup superuser"

chown -R cloudron:cloudron /app/data

exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/wanderer.conf
