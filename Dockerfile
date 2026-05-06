FROM flomp/wanderer-db@sha256:c1798be5822e5b802b0e235dba108a5cc0dca7609e1bc52b417c5cafb3981d89 AS upstream-db
FROM flomp/wanderer-web@sha256:49eefcf02155639bf3b750cef96cef9c0f3260ece03348aec316aeb29d713c10 AS upstream-web
FROM node:22-bookworm-slim AS node-runtime

FROM cloudron/base:5.0.0

RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      supervisor ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

ARG MEILI_VERSION=v1.36.0
RUN curl -fsSL "https://github.com/meilisearch/meilisearch/releases/download/${MEILI_VERSION}/meilisearch-linux-amd64" \
      -o /usr/local/bin/meilisearch \
 && chmod +x /usr/local/bin/meilisearch

RUN mkdir -p /app/code/db /app/code/web
COPY --from=upstream-db /pocketbase /app/code/db/pocketbase
COPY --from=upstream-db /migrations /app/code/db/migrations

COPY --from=upstream-web /app /app/code/web
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node

COPY supervisord.conf /etc/supervisor/conf.d/wanderer.conf
COPY start.sh /app/code/start.sh
COPY pocketbase_start.sh /app/code/pocketbase_start.sh
COPY cloudron_setup.js /app/code/cloudron_setup.js
COPY patch_web_bundle.js /app/code/patch_web_bundle.js
COPY CloudronManifest.json /app/code/CloudronManifest.json
RUN ln -sf /usr/local/bin/node /usr/bin/node \
 && /usr/local/bin/node /app/code/patch_web_bundle.js \
 && chmod +x /app/code/start.sh /app/code/pocketbase_start.sh

EXPOSE 3000 8090
CMD ["/app/code/start.sh"]
