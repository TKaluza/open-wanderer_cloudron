# wanderer-cloudron

Cloudron package for [wanderer](https://wanderer.to).

## Cloudron layout

This package runs Wanderer as one Cloudron app with three supervised processes:

| Service | Source | Internal port |
| --- | --- | --- |
| wanderer-web | pinned `flomp/wanderer-web` image | 3000 |
| PocketBase | pinned `flomp/wanderer-db` executable | 8090 |
| Meilisearch | upstream binary, v1.36 | 127.0.0.1:7700 |

PocketBase is bundled because Wanderer's backend ships custom migrations that
configure both PocketBase and Meilisearch. The browser talks directly to the
PocketBase API through Cloudron's extra HTTP domain, `POCKETBASE_DOMAIN`.

Process supervision is handled by `supervisord`. Runtime state lives under
`/app/data/` through Cloudron's localstorage addon.

## Cloudron addons used

- `localstorage` for PocketBase data, uploads, generated keys, and Meili indices
- `oidc` for Cloudron SSO values consumed by the PocketBase startup setup helper
- `sendmail` for outgoing mail, mapped to Wanderer's `POCKETBASE_SMTP_*` env vars

## Build and install

```sh
docker build -t registry.example.com/open-wanderer-cloudron:0.1.6 .
docker push registry.example.com/open-wanderer-cloudron:0.1.6
scripts/cloudron-install.sh \
  --image registry.example.com/open-wanderer-cloudron:0.1.6 \
  --location wanderer.example.com
```

Update loop:

```sh
docker build -t registry.example.com/open-wanderer-cloudron:0.1.6 .
docker push registry.example.com/open-wanderer-cloudron:0.1.6
cloudron update --app wanderer.example.com --image registry.example.com/open-wanderer-cloudron:0.1.6
```

## First-run setup

This app bundles Wanderer's PocketBase backend. Do not install a separate
Cloudron PocketBase app for Wanderer.

Cloudron exposes the bundled PocketBase backend on the extra HTTP domain chosen
during install. Open the admin panel at `https://${POCKETBASE_DOMAIN}/_/`, for
example `https://wanderer-pb.example.com/_/`.

The app creates the first PocketBase superuser on initial startup:

- Email: `admin@cloudron.local`
- Password: `changeme123`

Change this password immediately after first login. This account is separate
from regular Wanderer accounts and manages backend collections, settings,
backups, and OAuth providers.

The package uses Cloudron's addon env automatically:

- `CLOUDRON_OIDC_*` for OIDC login
- `CLOUDRON_MAIL_*` for outgoing mail
- `POCKETBASE_DOMAIN` for the bundled PocketBase API/admin domain

Package-specific defaults:

- `PUBLIC_DISABLE_SIGNUP=true`
- `WANDERER_OIDC_ONLY=true`
- `WANDERER_DEFAULT_MAP_STYLE=OpenHikingMap`

Edit env values in Cloudron under App -> Environment Variables, or with:

```sh
cloudron env set --app <app-domain> NAME=value
cloudron restart --app <app-domain>
```

After startup, verify that the `Cloudron` OIDC provider exists in the
PocketBase `users` collection and that mail settings use Cloudron's SMTP relay.
If either is missing, check the app logs for `cloudron-setup` startup errors.

## Things to verify before publishing

- `docker build .` succeeds with the pinned upstream image digests.
- The image contains `/app/code/db/pocketbase`, `/app/code/db/migrations`, and
  `/app/code/web/build/index.js`.
- The Cloudron health check path `/favicon.png` returns 2xx without requiring a
  live PocketBase API request.
- `POCKETBASE_DOMAIN` is registered by Cloudron and points to the bundled
  PocketBase service on port 8090.
- `PUBLIC_POCKETBASE_URL` resolves to `https://${POCKETBASE_DOMAIN}` at runtime.
- The PocketBase admin panel opens at `https://${POCKETBASE_DOMAIN}/_/`.
- New installs create the initial PocketBase superuser documented in
  `POSTINSTALL.md`.
- The `Cloudron` OIDC provider appears under the PocketBase `users` collection
  after the `cloudron-setup` process completes.
- Regular Wanderer users authenticate through Cloudron OIDC only by default.
- New/default map sessions use `OpenHikingMap`.

## Runtime notes

- See `CLOUDRON.md` for OIDC, SMTP, and PocketBase operational details.
- Valhalla is not bundled. Routing uses public OSM endpoints by default.
- `PUBLIC_PRIVATE_INSTANCE=true` can be set after install if the instance should
  be limited to logged-in users.
- `PUBLIC_DISABLE_SIGNUP=false` and `WANDERER_OIDC_ONLY=false` can be set if a
  non-Cloudron local-user login flow is intentionally needed.
- Cloudron app backups cover `/app/data`, including PocketBase data and uploads.
  Meilisearch can be reconstructed from PocketBase, but its local data is kept
  for faster restarts.
- Restore PocketBase backups only into the same Wanderer minor version, for
  example from Wanderer `0.17.x` into another `0.17.x` installation.
